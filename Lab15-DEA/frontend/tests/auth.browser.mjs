import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { connectCdp } from './helpers/cdpClient.mjs'
import { stopOwnedProcess } from './helpers/ownedProcess.mjs'
import { testCredentials } from './helpers/testLogin.mjs'

const lab = fileURLToPath(new URL('../../', import.meta.url))
const runtime = join(lab, '.runtime')
const evidence = join(lab, 'evidencias', '03-autenticacion-frontend')
const origin = 'http://localhost:5187'
const backend = 'http://127.0.0.1:8016/api/'
const capture = process.argv.includes('--capture')
const browserPath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)
assert.ok(browserPath, 'Chrome or Edge is required.')
assert.equal((await fetch(backend + 'products/')).status, 200, 'Start the isolated Django test server.')
await mkdir(runtime, { recursive: true })
if (capture) await mkdir(evidence, { recursive: true })
const profile = await mkdtemp(join(runtime, 'auth-chromium-'))
const browser = spawn(browserPath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true, stdio: 'ignore' })

const requests = new Map()
const observed = []
const exceptions = []
const interceptionErrors = []
let client
let passed = 0

try {
  let port
  for (let attempt = 0; attempt < 100 && !port; attempt += 1) {
    try {
      port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim()
    } catch (error) {
      if (!['ENOENT', 'EBUSY'].includes(error.code)) throw error
      await delay(100)
    }
  }
  assert.ok(port, 'Chromium did not start')
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  client = await connectCdp(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  const { send, evaluate, waitFor, screenshot } = client
  client.onEvent(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') exceptions.push('Uncaught browser exception')
    if (method === 'Network.requestWillBeSent' && params.request.url.startsWith(backend)) {
      const request = params.request
      const bearer = Object.entries(request.headers).some(([key, value]) =>
        key.toLowerCase() === 'authorization' && value.startsWith('Bearer '))
      const pathname = new URL(request.url).pathname
      const entry = { method: request.method, pathname, bearer, status: undefined }
      requests.set(params.requestId, entry)
      observed.push(entry)
    }
    if (method === 'Network.responseReceived' && requests.has(params.requestId)) {
      requests.get(params.requestId).status = params.response.status
    }
    if (method === 'Network.loadingFailed' && params.canceled && requests.has(params.requestId)) {
      requests.get(params.requestId).canceled = true
    }
    if (method === 'Fetch.requestPaused') {
      const { requestId, request } = params
      const fixture = request.method === 'POST' ? {
        postData: Buffer.from(JSON.stringify({ refresh: 'invalid-test-value' })).toString('base64'),
      } : {}
      send('Fetch.continueRequest', { requestId, ...fixture }).catch(() => interceptionErrors.push('Request could not resume'))
    }
  })
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1340, height: 860, deviceScaleFactor: 1, mobile: false })

  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const goto = path => evaluate(`import('/src/components/Router/navigation.js').then(({ navigate }) => navigate(${JSON.stringify(path)}))`)
  const snap = name => capture && screenshot(join(evidence, name))
  const passwordInput = '#login-password'
  const orderEndpoint = '/api/orders/'
  const refreshEndpoint = '/api/token/refresh/'
  const loginEndpoint = '/api/token/'
  const traffic = (from, pathname, method) =>
    observed.slice(from).filter(entry => entry.pathname === pathname && entry.method === method)
  async function check(label, operation) {
    await operation()
    passed += 1
    console.log(`PASS ${label}`)
  }
  async function fill(selector, value) {
    await evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)})
      input.focus()
      input.select()
    })()`)
    await send('Input.insertText', { text: value })
  }
  async function submit(credentials, doubleSubmit = false) {
    await waitFor('Boolean(document.querySelector("#login-password:not([disabled])"))')
    await fill('#login-username', credentials.username)
    await fill(passwordInput, credentials.password)
    if (doubleSubmit) {
      await evaluate(`(() => {
        const form = document.querySelector('.ts-login-form')
        form.requestSubmit()
        form.requestSubmit()
      })()`)
    } else {
      await click('.ts-login-form button[type="submit"]')
    }
  }
  async function waitForUser(username) {
    await waitFor(`document.querySelector('.ts-user-name')?.textContent === ${JSON.stringify(username)}`)
  }

  const first = await testCredentials()
  const second = await testCredentials('CUSTOMER_B')
  const staff = await testCredentials('STORE_STAFF')
  await send('Page.navigate', { url: origin + '/catalog' })

  await check('Catálogo público sin Bearer y exámenes protegidos en la aplicación heredada', async () => {
    await waitFor('document.querySelectorAll(".ts-product-card").length === 8')
    assert.ok(traffic(0, '/api/products/', 'GET').some(entry => entry.status === 200 && !entry.bearer))
    await evaluate('document.querySelector("#catalog-results").scrollIntoView()')
    await waitFor('Array.from(document.querySelectorAll(".ts-product-card img")).slice(0, 4).every(img => img.complete && img.naturalWidth > 0)')
    await snap('01-catalogo-publico.png')
    await goto('/quiz')
    await waitFor(`document.querySelectorAll('.movie-card').length === 8 && Boolean(document.querySelector('#exams a[href^="/login"]'))`)
    assert.equal(traffic(0, '/api/exams/', 'GET').length, 0)
  })

  await check('Pedidos, alta, edición y confirmación requieren iniciar sesión', async () => {
    await goto('/catalog')
    await waitFor('Boolean(document.querySelector(".ts-add-cart"))')
    await click('.ts-add-cart')
    for (const path of ['/orders', '/products/new', '/products/1/edit', '/checkout']) {
      await goto(path)
      await waitFor(`location.pathname === '/login' && new URLSearchParams(location.search).get('next') === ${JSON.stringify(path)}`)
    }
    assert.equal(traffic(0, orderEndpoint, 'GET').length, 0)
  })

  await check('Formulario valida campos y muestra credenciales incorrectas sin renovar', async () => {
    const from = observed.length
    await click('.ts-login-form button[type="submit"]')
    await waitFor('Boolean(document.querySelector("#login-username-error")) && Boolean(document.querySelector("#login-password-error"))')
    assert.equal(traffic(from, loginEndpoint, 'POST').length, 0)
    await submit({ ...first, password: 'invalid-form-fixture' })
    await waitFor('document.querySelector(".ts-login-error")?.textContent.includes("incorrectos")')
    assert.deepEqual(traffic(from, loginEndpoint, 'POST').map(entry => [entry.status, entry.bearer]), [[401, false]])
    assert.equal(traffic(from, refreshEndpoint, 'POST').length, 0)
    await snap('02-formulario-login.png')
  })

  await check('Inicio de sesión, carrito conservado y pedido creado con Bearer automático', async () => {
    const from = observed.length
    await submit(first, true)
    await waitForUser(first.username)
    await waitFor('location.pathname === "/checkout" && Boolean(document.querySelector(".ts-checkout-lines li"))')
    assert.equal(await evaluate(`Boolean(document.querySelector('a[href="/products/new"]'))`), false)
    await snap('03-sesion-autenticada.png')
    await click('.ts-checkout button[type="submit"]')
    await waitFor('location.pathname === "/orders" && Boolean(document.querySelector(".ts-order"))')
    assert.deepEqual(traffic(from, loginEndpoint, 'POST').map(entry => [entry.status, entry.bearer]), [[200, false]])
    assert.deepEqual(traffic(from, orderEndpoint, 'POST').map(entry => [entry.status, entry.bearer]), [[201, true]])
    assert.ok(traffic(from, orderEndpoint, 'GET').some(entry => entry.status === 200 && entry.bearer))
    await snap('04-pedido-jwt.png')
  })

  await check('Dos peticiones con acceso vencido comparten una renovación y ambas se reintentan', async () => {
    await delay(7500)
    const from = observed.length
    assert.equal(await evaluate(`import('/src/services/orderService.js').then(({ default: orders }) =>
      Promise.all([orders.list(1), orders.list(1)]).then(results => results.every(data => data.results.length > 0)))`), true)
    const orders = traffic(from, orderEndpoint, 'GET')
    const renewals = traffic(from, refreshEndpoint, 'POST')
    assert.deepEqual(orders.map(entry => entry.status).sort(), [200, 200, 401, 401])
    assert.ok(orders.every(entry => entry.bearer))
    assert.deepEqual(renewals.map(entry => [entry.status, entry.bearer]), [[200, false]])
    for (const entry of [...orders, ...renewals]) {
      console.log(`HTTP ${entry.method} ${entry.pathname} -> ${entry.status} | Authorization: ${entry.bearer ? 'Bearer [oculto]' : 'ausente'}`)
    }
  })

  await check('Un cliente no puede administrar y su 403 no provoca renovación', async () => {
    const from = observed.length
    await goto('/products/new')
    await waitFor('document.querySelector("main")?.textContent.includes("Acceso reservado")')
    const denied = await evaluate(`import('/src/services/productService.js')
      .then(({ default: products }) => products.create({})).then(() => 0, error => error.response?.status)`)
    assert.equal(denied, 403)
    assert.deepEqual(traffic(from, '/api/products/', 'POST').map(entry => [entry.status, entry.bearer]), [[403, true]])
    assert.equal(traffic(from, refreshEndpoint, 'POST').length, 0)
    await waitForUser(first.username)
  })

  await check('Cierre manual y cambio de cuenta limpian la vista privada y conservan carrito', async () => {
    await goto('/catalog')
    await waitFor('Boolean(document.querySelector(".ts-add-cart"))')
    await click('.ts-add-cart')
    await click('.ts-header-session button')
    await waitFor('document.querySelector(".ts-user-name") === null && Number(document.querySelector(".ts-cart-count").textContent) === 1')
    await goto('/orders')
    await submit(second)
    await waitForUser(second.username)
    await waitFor('document.querySelector("main")?.textContent.includes("Aún no tienes pedidos")')
    assert.equal(await evaluate('document.querySelectorAll(".ts-order").length'), 0)
    assert.equal(await evaluate('Number(document.querySelector(".ts-cart-count").textContent)'), 1)
  })

  await check('Django rechaza renovación inválida y React redirige, sin otro intento', async () => {
    await delay(7500)
    const from = observed.length
    await send('Fetch.enable', { patterns: [{ urlPattern: backend + 'token/refresh/', requestStage: 'Request' }] })
    try {
      await goto('/catalog')
      await waitFor('Boolean(document.querySelector(".ts-product-card"))')
      await goto('/orders')
      await waitFor('location.pathname === "/login" && document.querySelector("[role=status]")?.textContent.includes("expiró")')
      const completed = traffic(from, orderEndpoint, 'GET').filter(entry => !entry.canceled)
      assert.deepEqual(completed.map(entry => [entry.status, entry.bearer]), [[401, true]])
      assert.deepEqual(traffic(from, refreshEndpoint, 'POST').map(entry => [entry.status, entry.bearer]), [[401, false]])
      assert.equal(await evaluate('Boolean(document.querySelector(".ts-user-name, .ts-order"))'), false)
      await snap('06-renovacion-rechazada.png')
    } finally {
      await send('Fetch.disable')
    }
    assert.deepEqual(interceptionErrors, [])
  })

  await check('Personal ve las acciones y una recarga elimina la sesión sin perder carrito', async () => {
    await submit(staff)
    await waitForUser(staff.username)
    await goto('/products/new')
    await waitFor('Boolean(document.querySelector("#product-image"))')
    assert.equal(await evaluate(`Boolean(document.querySelector('.ts-header a[href="/products/new"]'))`), true)
    const storageIsClean = () => evaluate(`Object.keys(localStorage).every(key =>
      ['lab15-dea:cart', 'lab10-dea:favoriteIds'].includes(key) &&
      !/eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+/.test(localStorage.getItem(key))) &&
      sessionStorage.length === 0 && document.cookie === ''`)
    assert.equal(await storageIsClean(), true)
    await evaluate('window.__oldAuthDocument = true')
    await send('Page.reload')
    await waitFor('!window.__oldAuthDocument && location.pathname === "/login" && Boolean(document.querySelector("#login-password"))')
    assert.equal(await evaluate('Boolean(document.querySelector(".ts-user-name"))'), false)
    assert.equal(await evaluate('Number(document.querySelector(".ts-cart-count").textContent)'), 1)
    assert.equal(await storageIsClean(), true)
  })

  assert.deepEqual(exceptions, [])
  console.log(JSON.stringify({ passed, failed: 0 }))
  if (capture) {
    const source = await readFile(join(lab, 'frontend/src/services/api.js'), 'utf8')
    const snippet = source.slice(source.indexOf('api.interceptors.request.use('), source.indexOf('function renew(')).trim()
    const safeTraffic = observed.filter(entry => entry.method !== 'OPTIONS' &&
      [loginEndpoint, orderEndpoint, refreshEndpoint].includes(entry.pathname) && entry.status)
      .map(entry => `${entry.method.padEnd(5)} ${entry.pathname.padEnd(20)} ${entry.status}  ${entry.bearer ? 'Bearer [oculto]' : '[sin Authorization]'}`)
    await writeFile(join(runtime, 'phase03-interceptor-evidence.txt'), [
      'Lab15-DEA / Fase 03 — Interceptor y tráfico real de Chromium',
      '', 'frontend/src/services/api.js', snippet, '', 'Método y ruta              HTTP  Authorization',
      ...safeTraffic, '',
      'El acceso vencido produjo dos 401, un solo refresh 200 y dos reintentos 200.',
      'El refresh inválido produjo 401 y TechStore volvió a la pantalla de ingreso.',
    ].join('\n'), 'utf8')
  }
} finally {
  if (client) {
    await client.send('Browser.close').catch(() => {})
    client.close()
  }
  if (browser.exitCode === null && browser.signalCode === null) await stopOwnedProcess(browser)
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
