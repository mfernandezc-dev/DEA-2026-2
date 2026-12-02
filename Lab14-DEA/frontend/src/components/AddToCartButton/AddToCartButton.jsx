import { useContext } from 'react'
import { CartContext } from '../../cart/CartContext.js'

export default function AddToCartButton({ product }) {
  const { lines, addProduct } = useContext(CartContext)
  const quantity = lines.find(line => line.id === product.id)?.quantity ?? 0
  const atLimit = quantity >= product.stock
  return <button type="button" className="ts-button ts-primary ts-add-cart"
    disabled={atLimit} onClick={() => addProduct(product)}
    aria-label={atLimit ? `Stock máximo de ${product.name} en el carrito` : `Agregar ${product.name} al carrito`}>
    {product.stock === 0 ? 'Agotado' : atLimit ? 'Límite de stock' : 'Agregar al carrito'}
  </button>
}
