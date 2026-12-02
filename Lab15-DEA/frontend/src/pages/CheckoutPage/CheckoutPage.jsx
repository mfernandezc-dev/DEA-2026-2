import { useContext, useState } from 'react'
import { AuthContext } from '../../auth/AuthContext.jsx'
import { CartContext } from '../../cart/CartContext.js'
import { formatCartPrice } from '../../cart/cart.js'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import { Link } from '../../components/Router/Router.jsx'
import { navigate } from '../../components/Router/navigation.js'
import { getOrderError } from '../../services/orderService.js'
import { isRequestCanceled } from '../../services/api.js'

export default function CheckoutPage() {
  const { session } = useContext(AuthContext)
  const { lines, total, placeOrder, buying } = useContext(CartContext)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      const order = await placeOrder()
      if (order && /^\/checkout\/?$/.test(window.location.pathname)) {
        navigate('/orders', { replace: true })
      }
    } catch (failure) {
      if (!isRequestCanceled(failure)) setError(getOrderError(failure))
    }
  }

  if (!lines.length && !buying) return <div className="ts-editor">
    <EmptyState title="Confirmar compra" description="Tu carrito está vacío. Agrega productos para continuar.">
      <Link className="ts-button ts-primary" href="/catalog">Volver al catálogo</Link>
    </EmptyState>
  </div>

  return <section className="ts-editor ts-checkout" aria-labelledby="checkout-title">
    <Link className="ts-back" href="/cart">← Volver al carrito</Link>
    <h1 id="checkout-title">Confirmar compra<span>.</span></h1>
    <form className="ts-cart-summary" onSubmit={submit}>
      <ul className="ts-checkout-lines">
        {lines.map(line => <li key={line.id}><span>{line.name}</span><strong>× {line.quantity}</strong></li>)}
      </ul>
      <div className="ts-cart-total">
        <span>Total provisional</span><strong>{formatCartPrice(total)}</strong>
      </div>
      <p>El servidor comprobará el precio y el stock al crear el pedido de {session.user.username}.</p>
      {error && <p className="ts-login-error" role="alert">{error}</p>}
      <button type="submit" className="ts-button ts-primary" disabled={buying || !lines.length}>
        {buying ? 'Procesando…' : 'Realizar pedido'}
      </button>
    </form>
  </section>
}
