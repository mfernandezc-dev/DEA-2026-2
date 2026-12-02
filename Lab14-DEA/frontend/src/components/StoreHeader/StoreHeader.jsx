import { useContext } from 'react'
import { AuthContext } from '../../auth/AuthContext.jsx'
import { getDisplayName } from '../../auth/session.js'
import { CartContext } from '../../cart/CartContext.js'
import { Link } from '../Router/Router.jsx'

export default function StoreHeader({ path }) {
  const { session, signOut } = useContext(AuthContext)
  const { units } = useContext(CartContext)
  return <>
    <div className="ts-topbar">Tecnología para tu día a día <span>Proyecto académico · DEA 2026</span></div>
    <header className="ts-header">
      <div className="ts-container ts-navigation">
        <Link href="/" className="ts-brand" aria-label="TechStore, inicio"><span className="ts-logo" aria-hidden="true">T<span>↗</span></span><span>Tech<span>Store</span><small>TECNOLOGÍA A TU ALCANCE</small></span></Link>
        <nav aria-label="Navegación principal de TechStore">
          <Link href="/" aria-current={path === '/' || path === '/catalog' ? 'page' : undefined}>Catálogo</Link>
          <Link href="/quiz">Quiz y cine ↗</Link>
          <Link className="ts-header-cart" href="/cart" aria-current={path === '/cart' || path === '/checkout' ? 'page' : undefined}>
            Carrito <span className="ts-cart-count" aria-live="polite" aria-label={`${units} ${units === 1 ? 'unidad' : 'unidades'}`}>{units}</span>
          </Link>
          <Link href="/orders" aria-current={path === '/orders' ? 'page' : undefined}>Mis pedidos</Link>
          {session?.user.is_staff && <Link href="/products/new" className="ts-button ts-primary" aria-current={path === '/products/new' ? 'page' : undefined}><span aria-hidden="true">＋</span> Nuevo producto</Link>}
          {session ? <div className="ts-header-session">
            <span className="ts-user-name">{getDisplayName(session.user)}</span>
            <button type="button" className="ts-button ts-secondary" onClick={signOut}>Cerrar sesión</button>
          </div> : <Link href="/login" aria-current={path === '/login' ? 'page' : undefined}>Ingresar</Link>}
        </nav>
      </div>
    </header>
  </>
}
