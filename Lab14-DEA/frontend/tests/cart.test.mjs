import assert from 'node:assert/strict'
import test from 'node:test'
import { cartReducer, formatCartPrice, restoreCart, subtotalCents, summarizeCart } from '../src/cart/cart.js'

const first = { id: 1, name: 'First product', image: '/first.png', stock: 3, price: '19.90' }
const second = { id: 2, name: 'Second product', image: '/second.png', stock: 5, price: '0.20' }
const add = (lines, product = first) => cartReducer(lines, { type: 'add', product })
const setQuantity = (lines, id, quantity) => cartReducer(lines, { type: 'quantity', id, quantity })

test('adds one line per product and caps repeated additions at available stock', () => {
  let lines = []
  assert.deepEqual(add(lines, { ...first, stock: 0 }), [])
  for (let attempt = 0; attempt < 4; attempt += 1) lines = add(lines)
  lines = add(lines, second)
  assert.deepEqual(lines.map(line => [line.id, line.quantity]), [[1, 3], [2, 1]])
  assert.deepEqual(add(lines, { ...first, price: '1.001' }), lines)
})

test('changes and removes lines while rejecting invalid quantities', () => {
  const lines = add(add(add([])), second)
  const updated = setQuantity(lines, first.id, 1)
  assert.equal(updated[0].quantity, 1)
  for (const invalid of [0, -1, 1.5, 4, '2', null, Infinity]) {
    assert.deepEqual(setQuantity(updated, first.id, invalid), updated)
  }
  assert.deepEqual(cartReducer(updated, { type: 'remove', id: first.id }), [updated[1]])
})

test('refreshes the stored price and caps units using newly observed stock', () => {
  const lines = add(add(add([])), second)
  const refreshed = cartReducer(lines, {
    type: 'refresh', products: [{ ...first, price: '22.25', stock: 1 }, { ...second, stock: 0 }],
  })
  assert.deepEqual(refreshed.map(line => [line.id, line.quantity, line.priceCents]), [[1, 1, 2225]])
})

test('handles malformed storage and recovers unique valid lines from a mixed list', () => {
  for (const invalid of ['!', '{"lines":[]}', null, '[null,{},false]']) {
    assert.deepEqual(restoreCart(invalid), [])
  }
  const [line] = add([])
  const stored = [{ ...line, quantity: 9 }, { ...line, name: 'Duplicate' }, { ...line, id: 2, quantity: 0 }, { ...line, id: 3, priceCents: -1 }]
  assert.deepEqual(restoreCart(JSON.stringify(stored)), [{ ...line, quantity: 3 }])
  assert.deepEqual(restoreCart(JSON.stringify([line])), [line])
})

test('calculates counts, subtotals and totals in exact PEN cents', () => {
  const lines = add(add(add([])), second)
  assert.equal(subtotalCents(lines[0]), 3980n)
  assert.deepEqual(summarizeCart(lines), { units: 3, total: 4000n })
  assert.match(formatCartPrice(4000n), /S\/\s*40\.00/)
  assert.equal(subtotalCents({ priceCents: 9999999999, quantity: 2147483647 }), 21474836467852516353n)
  assert.match(formatCartPrice(21474836467852516353n), /\.53$/)
})
