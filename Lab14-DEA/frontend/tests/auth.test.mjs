import assert from 'node:assert/strict'
import test from 'node:test'
import { getReturnPath, loginFor } from '../src/auth/returnPath.js'
import { getAuthSession, getDisplayName, parseSession, saveAuthSession, sessionStorageKey } from '../src/auth/session.js'
import api from '../src/services/api.js'
import authService, { getLoginError } from '../src/services/authService.js'

const account = { id: 1, username: 'fixture-user', first_name: '', last_name: '', is_staff: false }
const session = { user: account, token: 'fixture-token' }
const values = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  },
}

test('restores a saved session and removes both identity and token on logout', () => {
  values.set(sessionStorageKey, JSON.stringify({ ...session, password: 'fixture-only' }))
  assert.deepEqual(getAuthSession(), session)
  saveAuthSession(session)
  assert.deepEqual(JSON.parse(values.get(sessionStorageKey)), session)
  saveAuthSession(null)
  assert.equal(getAuthSession(), null)
  assert.equal(values.has(sessionStorageKey), false)
})

test('rejects invalid session data and uses username when names are absent', () => {
  assert.equal(parseSession({ ...session, token: '' }), null)
  assert.equal(parseSession({ ...session, user: { id: 'invalid' } }), null)
  assert.equal(getDisplayName(account), account.username)
  assert.equal(getDisplayName({ ...account, first_name: ' Given ', last_name: ' Name ' }), 'Given Name')
})

test('keeps the protected destination and rejects external or unexpected redirects', () => {
  const login = new URL(loginFor('/orders?source=catalog'), 'http://localhost:5174')
  assert.equal(getReturnPath(login.search), '/orders?source=catalog')
  assert.equal(getReturnPath('?next=%2Fcheckout%2F'), '/checkout/')
  for (const value of ['//elsewhere.test/orders', 'https://elsewhere.test/orders', '/orders-extra', '/login', '/orders/../quiz']) {
    assert.equal(getReturnPath(new URLSearchParams({ next: value })), '/')
  }
})

test('posts only the credentials and consumes the identity and token from the API', async () => {
  const result = await authService.login(
    { username: account.username, password: ' fixture password ', role: 'ignored' },
    { adapter: async config => {
      assert.equal(config.url, 'auth/login/')
      assert.equal(config.method, 'post')
      assert.deepEqual(JSON.parse(config.data), { username: account.username, password: ' fixture password ' })
      assert.equal(config.headers.get('Authorization'), undefined)
      return { data: session }
    } },
  )
  assert.deepEqual(result, session)
})

test('maps authentication and validation errors from the API', () => {
  assert.deepEqual(getLoginError({ response: { status: 401, data: { detail: 'Invalid username or password.' } } }), {
    message: 'Usuario o contraseña incorrectos.',
  })
  assert.deepEqual(getLoginError({ response: { status: 400, data: { username: ['This field is required.'] } } }), {
    fields: { username: 'Este campo es obligatorio.' },
  })
})

test('adds the token only on opted-in requests under the configured API base', async () => {
  saveAuthSession(session)
  const adapter = async config => ({ data: config.headers.get('Authorization') })
  try {
    assert.equal((await api.get('orders/', { requiresAuth: true, adapter })).data, 'Token fixture-token')
    assert.equal((await api.get('products/', { adapter })).data, undefined)
    assert.equal((await api.get('https://elsewhere.test/api/orders/', { requiresAuth: true, adapter })).data, undefined)
    assert.equal((await api.get('orders/', { baseURL: 'https://elsewhere.test/api/', requiresAuth: true, adapter })).data, undefined)
    assert.equal((await api.get('../orders/', { requiresAuth: true, adapter })).data, undefined)
    saveAuthSession(null)
    assert.equal((await api.get('orders/', { requiresAuth: true, adapter })).data, undefined)
  } finally {
    saveAuthSession(null)
  }
})
