import { useCallback, useContext, useState } from 'react'
import { AuthContext } from '../../auth/AuthContext.jsx'
import { formatCartPrice } from '../../cart/cart.js'
import EmptyState from '../../components/EmptyState/EmptyState.jsx'
import LoadingState from '../../components/LoadingState/LoadingState.jsx'
import { Link } from '../../components/Router/Router.jsx'
import useStoreResource from '../../hooks/useStoreResource.js'
import orderService, { getOrderError } from '../../services/orderService.js'

const dateFormat = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' })
const formatPrice = value => formatCartPrice(BigInt(value.replace('.', '')))

export default function OrdersPage() {
  const { signOut } = useContext(AuthContext)
  const [page, setPage] = useState(1)
  const load = useCallback(signal => orderService.list(page, { signal }), [page])
  const { status, data, error, retry } = useStoreResource(load)
  return <section className="ts-editor ts-orders" aria-labelledby="orders-title">
    <h1 id="orders-title">Mis pedidos<span>.</span></h1>
    {status === 'loading' && <LoadingState message="Cargando pedidos…" />}
    {status === 'error' && <section className="ts-state ts-error" role="alert">
      <h2>No se pudo cargar el historial</h2>
      {error.response?.status === 401 ? <>
        <p>Vuelve a iniciar sesión para ver tus pedidos.</p>
        <button type="button" className="ts-button ts-primary" onClick={signOut}>Volver a ingresar</button>
      </> : <>
        <p>{getOrderError(error)}</p>
        <button type="button" className="ts-button ts-primary" onClick={retry}>Reintentar</button>
      </>}
    </section>}
    {status === 'success' && (data.results.length ? <>
      <div className="ts-orders-list">
        {data.results.map(order => <article className="ts-order" key={order.id} data-order-id={order.id}>
          <header className="ts-order-heading">
            <div><h2>Pedido #{order.id}</h2><time dateTime={order.created_at}>{dateFormat.format(new Date(order.created_at))}</time></div>
            <span className="ts-order-status">{order.status === 'pending' ? 'Pendiente' : order.status}</span>
          </header>
          <ul className="ts-order-items" aria-label="Productos del pedido">
            {order.items.map(item => <li key={item.product_id}>
              <div><strong>{item.product}</strong><p>{item.quantity} {item.quantity === 1 ? 'unidad' : 'unidades'} · {formatPrice(item.unit_price)} por unidad</p></div>
              <strong>{formatPrice(item.subtotal)}</strong>
            </li>)}
          </ul>
          <div className="ts-order-total"><span>Total definitivo</span><strong>{formatPrice(order.total)}</strong></div>
        </article>)}
      </div>
      {(data.previous || data.next) && <nav className="ts-orders-pagination" aria-label="Páginas de pedidos">
        <button type="button" className="ts-button ts-secondary" disabled={!data.previous} onClick={() => setPage(page - 1)}>Anterior</button>
        <span>Página {page}</span>
        <button type="button" className="ts-button ts-secondary" disabled={!data.next} onClick={() => setPage(page + 1)}>Siguiente</button>
      </nav>}
    </> : <EmptyState title="Aún no tienes pedidos" description="Cuando realices una compra aparecerá aquí.">
      <Link className="ts-button ts-primary" href="/catalog">Volver al catálogo</Link>
    </EmptyState>)}
  </section>
}
