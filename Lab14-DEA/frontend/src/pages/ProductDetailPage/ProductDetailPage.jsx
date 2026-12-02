import { useCallback, useContext, useEffect } from 'react'
import { CartContext } from '../../cart/CartContext.js'
import AddToCartButton from '../../components/AddToCartButton/AddToCartButton.jsx'
import ErrorState from '../../components/ErrorState/ErrorState.jsx'
import LoadingState from '../../components/LoadingState/LoadingState.jsx'
import { Link } from '../../components/Router/Router.jsx'
import useStoreResource from '../../hooks/useStoreResource.js'
import productService from '../../services/productService.js'
import { pen } from '../../utils/catalog.js'

export default function ProductDetailPage({ id }) {
  const { syncProducts } = useContext(CartContext)
  const load = useCallback(signal => productService.getById(id, { signal }), [id])
  const { status, data: product, error, retry } = useStoreResource(load)
  useEffect(() => {
    if (product) syncProducts([product])
  }, [product, syncProducts])
  return <section className="ts-editor">
    <Link className="ts-back" href="/catalog">← Volver al catálogo</Link>
    {status === 'loading' && <LoadingState message="Cargando producto…" />}
    {status === 'error' && <ErrorState onRetry={retry} notFound={error.response?.status === 404} />}
    {status === 'success' && <article className="ts-product-detail">
      <img src={product.image || '/product-placeholder.svg'} alt={product.name} width="900" height="600" onError={event => {
        if (!event.currentTarget.src.endsWith('/product-placeholder.svg')) event.currentTarget.src = '/product-placeholder.svg'
      }} />
      <div>
        <p className="ts-category-label">{product.category.name}</p>
        <h1>{product.name}</h1>
        <p className="ts-page-description">{product.description}</p>
        <div className="ts-price-row">
          <strong>{pen.format(Number(product.price))}</strong>
          <span>{product.stock ? `${product.stock} en stock` : 'Agotado'}</span>
        </div>
        <AddToCartButton product={product} />
      </div>
    </article>}
  </section>
}
