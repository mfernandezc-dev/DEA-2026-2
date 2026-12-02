import assert from 'node:assert/strict'
import test from 'node:test'
import { AxiosError, isCancel } from 'axios'
import { getReturnPath, loginFor } from '../src/auth/returnPath.js'
import { getDisplayName, parseUser } from '../src/auth/session.js'
import api, { getAuthSnapshot, signIn, signOut, subscribeToAuth } from '../src/services/api.js'
import { getLoginError } from '../src/services/authService.js'

const account = { id: 1, username: 'fixture-user', first_name: '', last_name: '', is_staff: false }
const pair = { user: account, access: 'initial-access-fixture', refresh: 'initial-refresh-fixture' }
const credentials = { username: account.username, password: ' fixture password ', role: 'ignored' }
const auth = { requiresAuth: true }

function respond(config, data, status = 200) {
  const response = { data, status, config, headers: {} }
  if (status >= 400) throw new AxiosError('Fixture error', 'ERR_BAD_REQUEST', config, undefined, response)
  return response
}

function withAdapter(t, adapter) {
  const original = api.defaults.adapter
  api.defaults.adapter = adapter
  t.after(() => { api.defaults.adapter = original; signOut() })
}

test('emits only the normalized identity, and drops it on sign-out without storage', async t => {
  const previous = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem() { assert.fail('Persistent read') }, setItem() { assert.fail('Persistent write') } },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: previous })
    else delete globalThis.localStorage
  })
  withAdapter(t, config => Promise.resolve(respond(config, { ...pair, user: { ...account, password: 'ignored' } })))
  const states = []
  const unsubscribe = subscribeToAuth(() => states.push(getAuthSnapshot()))
  t.after(unsubscribe)
  assert.equal(await signIn(credentials), undefined)
  assert.deepEqual(getAuthSnapshot(), { user: account, expired: false })
  signOut()
  assert.deepEqual(states, [{ user: account, expired: false }, { user: null, expired: false }])
})

test('rejects an invalid identity or token pair and uses username when names are absent', async t => {
  withAdapter(t, config => Promise.resolve(respond(config, { ...pair, access: '' })))
  await assert.rejects(signIn(credentials), /Invalid login response/)
  assert.equal(getAuthSnapshot().user, null)
  assert.equal(parseUser({ id: 'invalid' }), null)
  assert.equal(getDisplayName(account), account.username)
  assert.equal(getDisplayName({ ...account, first_name: ' Given ', last_name: ' Name ' }), 'Given Name')
})

test('keeps the protected destination and rejects external or unexpected redirects', () => {
  const login = new URL(loginFor('/orders?source=catalog'), 'http://localhost:5185')
  assert.equal(getReturnPath(login.search), '/orders?source=catalog')
  assert.equal(getReturnPath('?next=%2Fcheckout%2F'), '/checkout/')
  assert.equal(getReturnPath('?next=%2Fquiz'), '/quiz')
  for (const value of ['//elsewhere.test/orders', 'https://elsewhere.test/orders', '/orders-extra', '/login', '/orders/../quiz']) {
    assert.equal(getReturnPath(new URLSearchParams({ next: value })), '/')
  }
})

test('posts only credentials to the JWT endpoint and consumes its identity', async t => {
  withAdapter(t, async config => {
    assert.equal(config.url, 'token/')
    assert.equal(config.method, 'post')
    assert.deepEqual(JSON.parse(config.data), { username: account.username, password: ' fixture password ' })
    assert.equal(config.headers.has('Authorization'), false)
    return respond(config, pair)
  })
  await signIn(credentials)
  assert.deepEqual(getAuthSnapshot().user, account)
})

test('maps credential, validation and connection errors without exposing credentials', async t => {
  const methods = []
  withAdapter(t, async config => { methods.push(config.url); return respond(config, {}, 401) })
  await assert.rejects(signIn(credentials), error => {
    assert.equal(error.config, undefined)
    assert.equal(error.request, undefined)
    assert.deepEqual(getLoginError(error), { message: 'Usuario o contraseña incorrectos.' })
    return true
  })
  assert.deepEqual(methods, ['token/'])
  assert.deepEqual(getLoginError({ response: { status: 400, data: { username: ['This field is required.'] } } }), {
    fields: { username: 'Este campo es obligatorio.' },
  })
  assert.match(getLoginError({ isAxiosError: true }).message, /conectar/)
  assert.match(getLoginError({ response: { status: 429 } }).message, /Demasiados intentos/)
})

test('adds Bearer only for authenticated requests under the configured API base', async t => {
  withAdapter(t, async config => respond(config, config.url === 'token/' ? pair : config.headers.get('Authorization')))
  await signIn(credentials)
  assert.equal((await api.get('orders/', auth)).data, `Bearer ${pair.access}`)
  for (const [url, config] of [
    ['products/', {}], ['https://elsewhere.test/api/orders/', auth],
    ['orders/', { ...auth, baseURL: 'https://elsewhere.test/api/' }],
    ['../orders/', auth], ['token/refresh/', auth],
  ]) {
    assert.equal((await api.get(url, config)).data, undefined)
  }
  signOut()
  assert.equal((await api.get('orders/', auth)).data, undefined)
})

test('shares one renewal across concurrent and late 401 responses and retries each original', async t => {
  const renewed = 'renewed-access-fixture'
  const delayed = Promise.withResolvers()
  const refreshStarted = Promise.withResolvers()
  const finishRefresh = Promise.withResolvers()
  let renewals = 0
  const requests = []
  withAdapter(t, async config => {
    if (config.url === 'token/') return respond(config, pair)
    if (config.url === 'token/refresh/') {
      renewals += 1
      assert.equal(config.headers.has('Authorization'), false)
      assert.equal(JSON.parse(config.data).refresh, pair.refresh)
      refreshStarted.resolve()
      await finishRefresh.promise
      return respond(config, { access: renewed })
    }
    const current = config.headers.get('Authorization') === `Bearer ${renewed}`
    requests.push([config.params.page, current])
    if (config.params.page === 3 && !current) await delayed.promise
    return respond(config, current ? config.params.page : {}, current ? 200 : 401)
  })
  await signIn(credentials)
  const results = [1, 2, 3].map(page => api.get('orders/', { ...auth, params: { page } }))
  await refreshStarted.promise
  assert.equal(renewals, 1)
  finishRefresh.resolve()
  assert.deepEqual((await Promise.all(results.slice(0, 2))).map(result => result.data), [1, 2])
  delayed.resolve()
  assert.equal((await results[2]).data, 3)
  assert.equal(renewals, 1)
  for (const page of [1, 2, 3]) assert.deepEqual(requests.filter(([value]) => value === page), [[page, false], [page, true]])
})

test('does not refresh for 403, network errors or 401 from public requests', async t => {
  withAdapter(t, async config => {
    if (config.url === 'token/') return respond(config, pair)
    assert.notEqual(config.url, 'token/refresh/')
    if (config.url === 'offline/') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    return respond(config, {}, config.url === 'products/' ? 401 : 403)
  })
  await signIn(credentials)
  await assert.rejects(api.post('products/edit/', {}, auth), error => error.response?.status === 403)
  await assert.rejects(api.get('offline/', auth), error => error.code === 'ERR_NETWORK')
  await assert.rejects(api.get('products/'), error => error.response?.status === 401)
  assert.deepEqual(getAuthSnapshot(), { user: account, expired: false })
})

for (const scenario of ['refresh rejected', 'refresh offline', 'retry still unauthorized']) {
  test(`expires the session without looping when ${scenario}`, async t => {
    let renewals = 0
    let orders = 0
    withAdapter(t, async config => {
      if (config.url === 'token/') return respond(config, pair)
      if (config.url === 'token/refresh/') {
        renewals += 1
        if (scenario === 'refresh offline') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
        return respond(config, { access: 'renewed-fixture' }, scenario === 'refresh rejected' ? 401 : 200)
      }
      orders += 1
      return respond(config, {}, 401)
    })
    await signIn(credentials)
    await assert.rejects(api.get('orders/', auth), error => error.response?.status === 401)
    assert.equal(renewals, 1)
    assert.equal(orders, scenario === 'retry still unauthorized' ? 2 : 1)
    assert.deepEqual(getAuthSnapshot(), { user: null, expired: true })
  })
}

test('a pending refresh cannot restore a logged-out session or overwrite a newer login', async t => {
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const other = { ...account, id: 2, username: 'second-fixture-user' }
  withAdapter(t, async config => {
    if (config.url === 'token/') {
      return respond(config, JSON.parse(config.data).username === other.username
        ? { ...pair, user: other, access: 'second-access-fixture' } : pair)
    }
    if (config.url === 'token/refresh/') {
      started.resolve()
      await finish.promise
      return respond(config, { access: 'obsolete-refresh-result' })
    }
    return respond(config, {}, 401)
  })
  await signIn(credentials)
  const request = assert.rejects(api.get('orders/', auth))
  await started.promise
  signOut()
  assert.equal(getAuthSnapshot().user, null)
  await signIn({ ...credentials, username: other.username })
  finish.resolve()
  await request
  assert.deepEqual(getAuthSnapshot(), { user: other, expired: false })
})

test('a private response from an old user is discarded after account change', async t => {
  const sent = Promise.withResolvers()
  const finish = Promise.withResolvers()
  withAdapter(t, async config => {
    if (config.url === 'token/') return respond(config, pair)
    sent.resolve()
    await finish.promise
    return respond(config, { private: 'previous session fixture' })
  })
  await signIn(credentials)
  const request = assert.rejects(api.get('orders/', auth), isCancel)
  await sent.promise
  signOut()
  await signIn(credentials)
  finish.resolve()
  await request
})
