import { pen } from '../utils/catalog.js'

export const cartStorageKey = 'lab14-dea:cart'

function validProduct(product) {
  return Number.isSafeInteger(product?.id) && product.id > 0 &&
    typeof product.name === 'string' && Boolean(product.name.trim()) &&
    typeof product.image === 'string' &&
    Number.isSafeInteger(product.stock) && product.stock >= 0 &&
    Number.isSafeInteger(product.priceCents) && product.priceCents >= 0
}

function productSnapshot({ id, name, image, stock, price }) {
  const priceText = String(price)
  if (!/^\d+(\.\d{1,2})?$/.test(priceText)) return null
  const [whole, fraction = ''] = priceText.split('.')
  const product = { id, name, image: image ?? '', stock, priceCents: Number(whole + fraction.padEnd(2, '0')) }
  return validProduct(product) ? product : null
}

export function restoreCart(raw) {
  try {
    const stored = JSON.parse(raw)
    if (!Array.isArray(stored)) return []
    const lines = new Map()
    for (const line of stored) {
      if (!validProduct(line) || !line.stock || lines.has(line.id) ||
          !Number.isSafeInteger(line.quantity) || line.quantity < 1) continue
      const { id, name, image, stock, priceCents, quantity } = line
      lines.set(id, { id, name, image, stock, priceCents, quantity: Math.min(quantity, stock) })
    }
    return [...lines.values()]
  } catch {
    return []
  }
}

export function cartReducer(lines, action) {
  switch (action.type) {
    case 'add': {
      const product = productSnapshot(action.product)
      if (!product) return lines
      const previous = lines.find(line => line.id === product.id)
      if (!product.stock) return previous ? lines.filter(line => line.id !== product.id) : lines
      const line = { ...product, quantity: Math.min(product.stock, (previous?.quantity ?? 0) + 1) }
      return previous ? lines.map(item => item === previous ? line : item) : [...lines, line]
    }
    case 'quantity':
      if (!Number.isSafeInteger(action.quantity) || action.quantity < 1) return lines
      return lines.map(line => line.id === action.id && action.quantity <= line.stock
        ? { ...line, quantity: action.quantity }
        : line)
    case 'remove':
      return lines.filter(line => line.id !== action.id)
    case 'purchased': {
      const quantities = new Map(action.lines.map(line => [line.id, line.quantity]))
      return lines.flatMap(line => {
        const purchased = quantities.get(line.id)
        if (!purchased) return [line]
        const quantity = line.quantity - purchased
        return quantity > 0 ? [{ ...line, quantity, stock: Math.max(quantity, line.stock - purchased) }] : []
      })
    }
    case 'refresh': {
      if (!lines.length) return lines
      const products = new Map()
      for (const source of action.products) {
        const product = productSnapshot(source)
        if (product) products.set(product.id, product)
      }
      return lines.flatMap(line => {
        const product = products.get(line.id)
        if (!product) return [line]
        return product.stock ? [{ ...product, quantity: Math.min(line.quantity, product.stock) }] : []
      })
    }
    default:
      return lines
  }
}

export const subtotalCents = line => BigInt(line.priceCents) * BigInt(line.quantity)

export function summarizeCart(lines) {
  return lines.reduce(({ units, total }, line) => ({
    units: units + line.quantity,
    total: total + subtotalCents(line),
  }), { units: 0, total: 0n })
}

export function formatCartPrice(cents) {
  const value = BigInt(cents)
  const fraction = String(value % 100n).padStart(2, '0')
  return pen.formatToParts(value / 100n).map(part => part.type === 'fraction' ? fraction : part.value).join('')
}
