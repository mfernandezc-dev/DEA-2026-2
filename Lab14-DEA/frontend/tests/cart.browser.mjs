import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { connectCdp } from './helpers/cdpClient.mjs'
import { stopOwnedProcess } from './helpers/ownedProcess.mjs'

const lab = fileURLToPath(new URL('../../', import.meta.url))
const runtime = join(lab, '.runtime')
const frontend = 'http://localhost:5174'
const api = 'http://127.0.0.1:8001/api/'
const capture = process.argv.includes('--capture')
const pen = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)
assert.ok(chrome, 'Chrome or Edge is required.')

async function availableProducts() {
  let next = api + 'products/'
  const products = []
  while (next) {
    const response = await fetch(next)
    assert.equal(response.status, 200)
    const page = await response.json()
    products.push(...page.results)
    next = page.next
  }
  return products
}

const original = await availableProducts()
const [first, second] = original.filter(product => product.stock >= 3 && product.stock <= 50)
assert.ok(first && second, 'The demo catalog must provide two in-stock products.')
await mkdir(runtime, { recursive: true })
const profile = await mkdtemp(join(runtime, 'cart-test-chrome-'))
assert.ok(profile.startsWith(runtime + sep))
const browser = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--user-data-dir=' + profile, 'about:blank',
], { windowsHide: true, stdio: 'ignore' })
let client
const snapshots = []
const exceptions = []
const passed = []

try {
  const activePort = join(profile, 'DevToolsActivePort')
  for (let attempt = 0; attempt < 100 && !existsSync(activePort); attempt += 1) await delay(100)
  const port = (await readFile(activePort, 'utf8')).split('\n')[0].trim()
  const address = 'http://127.0.0.1:' + port
  const browserTab = (await (await fetch(address + '/json/list')).json()).find(tab => tab.type === 'page')
  client = await connectCdp(browserTab.webSocketDebuggerUrl)
  client.onEvent(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') exceptions.push(params.exceptionDetails.text)
  })
  const evaluate = client.evaluate
  const wait = client.waitFor
  async function check(name, run) {
    await run()
    passed.push(name)
    console.log('PASS ' + name)
  }
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()')
  const cartCount = () => evaluate('Number(document.querySelector(".ts-cart-count").textContent)')
  const row = product => '[data-cart-product="' + product.id + '"]'
  const addButton = product => '[data-product-id="' + product.id + '"] .ts-add-cart'
  const stepper = (product, direction) => row(product) + ' .ts-cart-stepper button:' + direction + '-child'
  const quantity = product => evaluate('Number(document.querySelector(' + JSON.stringify(row(product) + ' .ts-line-quantity') + ').textContent)')
  const disabled = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').disabled')
  async function reload() {
    await evaluate('window.__oldCartDocument = true')
    await client.send('Page.reload')
    await wait('!window.__oldCartDocument && document.querySelector(".ts-cart-count") !== null')
  }
  async function screenshot(name) {
    if (!capture) return
    await wait('Array.from(document.querySelectorAll(".ts-cart-line img")).every(image => image.complete && image.naturalWidth > 0)')
    const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    snapshots.push([name, Buffer.from(image.data, 'base64')])
  }
  async function assertAmounts(firstUnits, secondUnits) {
    assert.equal(await quantity(first), firstUnits)
    assert.equal(await quantity(second), secondUnits)
    assert.equal(await cartCount(), firstUnits + secondUnits)
    assert.equal(await evaluate('document.querySelector(' + JSON.stringify(row(first) + ' .ts-cart-subtotal strong') + ').textContent'), pen.format(Number(first.price) * firstUnits))
    assert.equal(await evaluate('document.querySelector(' + JSON.stringify(row(second) + ' .ts-cart-subtotal strong') + ').textContent'), pen.format(Number(second.price) * secondUnits))
    assert.equal(await evaluate('document.querySelector(".ts-cart-total strong").textContent'),
      pen.format(Number(first.price) * firstUnits + Number(second.price) * secondUnits))
  }

  await client.send('Emulation.setDeviceMetricsOverride', { width: 1320, height: 860, deviceScaleFactor: 1, mobile: false })
  await client.send('Page.navigate', { url: frontend + '/cart' })
  await wait('document.querySelector(".ts-cart-page .ts-state") !== null')

  await check('empty cart shows zero units and links back to the catalog', async () => {
    assert.equal(await cartCount(), 0)
    await click('.ts-cart-page a[href="/catalog"]')
    await wait('location.pathname === "/catalog" && document.querySelector(".ts-product-card") !== null')
  })

  await check('adding from catalog and detail shares one cart and counter across routes', async () => {
    await click(addButton(first))
    await click(addButton(first))
    await wait('Number(document.querySelector(".ts-cart-count").textContent) === 2')
    await click('[data-product-id="' + second.id + '"] a[href="/products/' + second.id + '"]')
    await wait('document.querySelector(".ts-product-detail .ts-add-cart") !== null')
    assert.equal(await cartCount(), 2)
    await click('.ts-product-detail .ts-add-cart')
    await wait('Number(document.querySelector(".ts-cart-count").textContent) === 3')
    await click('nav a[href="/cart"]')
    await wait('location.pathname === "/cart" && document.querySelectorAll(".ts-cart-line").length === 2')
    await assertAmounts(2, 1)
    assert.match(await evaluate('document.querySelector(".ts-cart-summary").innerText'), /servidor confirmará el precio y el stock/)
    await screenshot('08-carrito-compartido.png')
  })

  await check('increment and decrement update quantities, subtotals and total in soles', async () => {
    await click(stepper(first, 'last'))
    await wait('Number(document.querySelector(".ts-cart-count").textContent) === 4')
    await assertAmounts(3, 1)
    await click(stepper(first, 'first'))
    await wait('Number(document.querySelector(".ts-cart-count").textContent) === 3')
    await assertAmounts(2, 1)
    assert.equal(await disabled(stepper(second, 'first')), true)
    await click(stepper(first, 'last'))
    await click(stepper(second, 'last'))
    await wait('Number(document.querySelector(".ts-cart-count").textContent) === 5')
  })

  await check('actual reload restores the two lines, quantities, totals and header count', async () => {
    await wait('JSON.parse(localStorage.getItem("lab14-dea:cart"))?.every((line, index) => line.quantity === [3, 2][index])')
    await reload()
    await wait('document.querySelectorAll(".ts-cart-line").length === 2')
    await assertAmounts(3, 2)
    await screenshot('09-carrito-persistente.png')
  })

  await check('stock limits disable increment in the cart and add in the catalog', async () => {
    for (let current = 3; current < first.stock; current += 1) await click(stepper(first, 'last'))
    assert.equal(await quantity(first), first.stock)
    assert.equal(await disabled(stepper(first, 'last')), true)
    await click(stepper(first, 'last'))
    assert.equal(await quantity(first), first.stock)
    await click('.ts-cart-page a[href="/catalog"]')
    await wait('location.pathname === "/catalog" && document.querySelector(' + JSON.stringify(addButton(first)) + ') !== null')
    assert.equal(await disabled(addButton(first)), true)
    await click('nav a[href="/cart"]')
    await wait('location.pathname === "/cart" && document.querySelectorAll(".ts-cart-line").length === 2')
  })

  await check('cart fits on mobile and confirmation still requires login', async () => {
    for (const width of [600, 390, 320]) {
      await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: true })
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
    }
    await click('.ts-cart-summary a[href="/checkout"]')
    await wait('location.pathname === "/login" && document.querySelector("#login-password") !== null')
    assert.equal(await evaluate('new URLSearchParams(location.search).get("next")'), '/checkout')
    await click('nav a[href="/cart"]')
    await wait('location.pathname === "/cart" && document.querySelectorAll(".ts-cart-line").length === 2')
  })

  await check('removing products updates the counter, total and empty state', async () => {
    await click(row(first) + ' .ts-cart-remove')
    await wait('document.querySelectorAll(".ts-cart-line").length === 1')
    assert.equal(await cartCount(), 2)
    assert.equal(await evaluate('document.querySelector(".ts-cart-total strong").textContent'), pen.format(Number(second.price) * 2))
    await click(row(second) + ' .ts-cart-remove')
    await wait('document.querySelector(".ts-cart-page .ts-state") !== null')
    assert.equal(await cartCount(), 0)
    await wait('localStorage.getItem("lab14-dea:cart") === null')
  })

  await check('invalid localStorage recovers to an empty cart after a reload', async () => {
    for (const raw of ['{invalid', '[null,{"id":1,"quantity":-10}]']) {
      await evaluate('localStorage.setItem("lab14-dea:cart", ' + JSON.stringify(raw) + ')')
      await reload()
      await wait('document.querySelector(".ts-cart-page .ts-state") !== null')
      assert.equal(await cartCount(), 0)
      await wait('localStorage.getItem("lab14-dea:cart") === null')
    }
  })

  await check('cart interaction leaves every catalog record and its stock intact', async () => {
    assert.deepEqual(await availableProducts(), original)
    assert.deepEqual(exceptions, [])
  })
  for (const [name, image] of snapshots) await writeFile(join(lab, 'evidencias', name), image, { flag: 'wx' })
  console.log(JSON.stringify({ passed: passed.length, evidence: snapshots.length }))
} finally {
  if (client) {
    await client.send('Browser.close').catch(() => {})
    client.close()
  }
  if (browser.exitCode === null && browser.signalCode === null) await stopOwnedProcess(browser)
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
}
