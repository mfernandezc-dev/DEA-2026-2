import { useContext } from 'react'
import { CartContext } from '../../cart/CartContext.js'
import { formatCartPrice, subtotalCents } from '../../cart/cart.js'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import { Link } from '../../components/Router/Router.jsx'

export default function CartPage() {
  const { lines, units, total, setQuantity, removeProduct } = useContext(CartContext)

  if (!lines.length) return <div className="ts-editor ts-cart-page">
    <EmptyState title="Carrito" description="Tu carrito está vacío. Agrega productos desde el catálogo.">
      <Link className="ts-button ts-primary" href="/catalog">Volver al catálogo</Link>
    </EmptyState>
  </div>

  return <section className="ts-editor ts-cart-page" aria-labelledby="cart-title">
    <Link className="ts-back" href="/catalog">← Seguir comprando</Link>
    <h1 id="cart-title">Carrito<span>.</span></h1>
    <div className="ts-cart-layout">
      <ul className="ts-cart-lines" aria-label="Productos del carrito">
        {lines.map(line => <li className="ts-cart-line" key={line.id} data-cart-product={line.id}>
          <img src={line.image || '/product-placeholder.svg'} alt="" width="128" height="96"
            onError={event => {
              if (!event.currentTarget.src.endsWith('/product-placeholder.svg')) event.currentTarget.src = '/product-placeholder.svg'
            }} />
          <div className="ts-cart-item">
            <Link className="ts-product-link" href={`/products/${line.id}`}>{line.name}</Link>
            <p>{formatCartPrice(line.priceCents)} por unidad</p>
            <button type="button" className="ts-cart-remove" onClick={() => removeProduct(line.id)}
              aria-label={`Quitar ${line.name} del carrito`}>Quitar</button>
          </div>
          <div className="ts-cart-quantity">
            <div className="ts-cart-stepper" role="group" aria-label={`Cantidad de ${line.name}`}>
              <button type="button" aria-label={`Disminuir cantidad de ${line.name}`} disabled={line.quantity <= 1}
                onClick={() => setQuantity(line.id, line.quantity - 1)}>−</button>
              <span className="ts-line-quantity">{line.quantity}</span>
              <button type="button" aria-label={`Aumentar cantidad de ${line.name}`} disabled={line.quantity >= line.stock}
                onClick={() => setQuantity(line.id, line.quantity + 1)}>+</button>
            </div>
            <p>Hasta {line.stock} en stock</p>
          </div>
          <div className="ts-cart-subtotal"><span>Subtotal</span><strong>{formatCartPrice(subtotalCents(line))}</strong></div>
        </li>)}
      </ul>
      <aside className="ts-cart-summary" aria-labelledby="cart-summary-title">
        <h2 id="cart-summary-title">Resumen</h2>
        <p>{units} {units === 1 ? 'unidad' : 'unidades'}</p>
        <div className="ts-cart-total">
          <span>Total provisional</span>
          <strong>{formatCartPrice(total)}</strong>
        </div>
        <p>El servidor confirmará el precio y el stock definitivos al procesar la compra.</p>
        <Link className="ts-button ts-primary" href="/checkout">Confirmar compra</Link>
      </aside>
    </div>
  </section>
}
