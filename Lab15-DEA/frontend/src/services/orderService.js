import api, { getApiErrorMessage } from './api.js'

const orderService = {
  async create(lines) {
    const items = lines.map(({ id, quantity }) => ({ product_id: id, quantity }))
    const { data } = await api.post('orders/', { items }, { requiresAuth: true })
    return data
  },

  async list(page, { signal } = {}) {
    const { data } = await api.get('orders/', { params: { page }, signal, requiresAuth: true })
    return data
  },
}

export function getOrderError(error) {
  const { status, data } = error.response ?? {}
  if (status === 409 && data?.detail === 'Insufficient stock.') {
    const product = data.product ? ` para ${data.product}` : ''
    return `Stock insuficiente${product}. Revisa las cantidades del carrito.`
  }
  if (status === 400 && data?.items) return 'Revisa los productos y las cantidades del carrito. Algún producto puede haber dejado de estar disponible.'
  return getApiErrorMessage(error, 'No se pudo completar la solicitud. Vuelve a intentarlo.')
}

export default orderService
