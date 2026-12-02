import { useContext, useEffect, useRef } from 'react'
import { Toaster } from 'react-hot-toast'
import LegacyApp from './LegacyApp.jsx'
import { AuthContext } from './auth/AuthContext.jsx'
import { getReturnPath, loginFor } from './auth/returnPath.js'
import { Link, Redirect } from './components/Router/Router.jsx'
import { navigate, useRouteLocation } from './components/Router/navigation.js'
import StoreHeader from './components/StoreHeader/StoreHeader.jsx'
import StoreFooter from './components/StoreFooter/StoreFooter.jsx'
import CatalogPage from './pages/CatalogPage/CatalogPage.jsx'
import CreateProductPage from './pages/CreateProductPage/CreateProductPage.jsx'
import EditProductPage from './pages/EditProductPage/EditProductPage.jsx'
import ProductDetailPage from './pages/ProductDetailPage/ProductDetailPage.jsx'
import LoginPage from './pages/LoginPage/LoginPage.jsx'
import CartPage from './pages/CartPage/CartPage.jsx'
import CheckoutPage from './pages/CheckoutPage/CheckoutPage.jsx'
import OrdersPage from './pages/OrdersPage/OrdersPage.jsx'
import EmptyState from './components/EmptyState/EmptyState.jsx'
import './styles/techstore.css'

export default function App() {
  const { session, expired } = useContext(AuthContext)
  const expiryHandled = useRef(false)
  const location = useRouteLocation()
  const queryIndex = location.indexOf('?')
  const pathname = queryIndex === -1 ? location : location.slice(0, queryIndex)
  const path = pathname.replace(/\/+$/, '') || '/'
  const search = queryIndex === -1 ? '' : location.slice(queryIndex)
  const edit = path.match(/^\/products\/([1-9]\d*)\/edit$/)
  const detail = path.match(/^\/products\/([1-9]\d*)$/)
  const catalogWrite = path === '/products/new' || Boolean(edit)
  const legacy = path === '/quiz'
  useEffect(() => {
    if (expired && !expiryHandled.current && path !== '/login') {
      navigate(loginFor(location), { replace: true })
    }
    expiryHandled.current = expired
  }, [expired, location, path])
  useEffect(() => {
    document.title = legacy ? 'Quiz y Cine Lumière | TechStore' : 'TechStore | Catálogo tecnológico'
    window.scrollTo(0, 0)
    const main = document.querySelector('main')
    main?.setAttribute('tabindex', '-1')
    main?.focus({ preventScroll: true })
  }, [location, legacy, session])

  if (legacy) return <><div className="legacy-return"><Link href="/">← Volver a TechStore</Link></div><LegacyApp user={session?.user} /></>
  let page
  if (path === '/login') {
    const returnPath = getReturnPath(search)
    page = session ? <Redirect to={returnPath} /> : <LoginPage returnPath={returnPath} />
  } else if (!session && (path === '/orders' || path === '/checkout' || catalogWrite)) page = <Redirect to={loginFor(location)} />
  else if (catalogWrite && !session.user.is_staff) page = <EmptyState title="Acceso reservado" description="La administración del catálogo requiere una cuenta de personal." />
  else if (path === '/orders') page = <OrdersPage key={session.user.id} />
  else if (path === '/checkout') page = <CheckoutPage key={session.user.id} />
  else if (path === '/cart') page = <CartPage />
  else if (path === '/' || path === '/catalog') page = <CatalogPage />
  else if (path === '/products/new') page = <CreateProductPage />
  else if (edit) page = <EditProductPage key={edit[1]} id={edit[1]} />
  else if (detail) page = <ProductDetailPage key={detail[1]} id={detail[1]} />
  else page = <EmptyState title="Página no encontrada" description="La dirección que buscas no existe."><Link className="ts-button ts-primary" href="/">Volver al catálogo</Link></EmptyState>

  return <div className="techstore">
    <a className="ts-skip" href="#store-main">Saltar al contenido</a>
    <StoreHeader path={path} />
    <main id="store-main" className="ts-container ts-main" tabIndex={-1}>{page}</main>
    <StoreFooter />
    <Toaster position="bottom-center" toastOptions={{ duration: 3500, ariaProps: { role: 'status', 'aria-live': 'polite' } }} />
  </div>
}
