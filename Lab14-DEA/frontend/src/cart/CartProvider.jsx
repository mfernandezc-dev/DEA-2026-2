import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import orderService from '../services/orderService.js'
import { CartContext } from './CartContext.js'
import { cartReducer, cartStorageKey, restoreCart, summarizeCart } from './cart.js'

function loadCart() {
  try {
    return restoreCart(window.localStorage.getItem(cartStorageKey))
  } catch {
    return []
  }
}

export default function CartProvider({ children }) {
  const [lines, dispatch] = useReducer(cartReducer, undefined, loadCart)
  const [buying, setBuying] = useState(false)
  const purchasePending = useRef(false)
  const syncProducts = useCallback(products => dispatch({ type: 'refresh', products }), [])
  const { units, total } = summarizeCart(lines)

  useEffect(() => {
    try {
      if (lines.length) window.localStorage.setItem(cartStorageKey, JSON.stringify(lines))
      else window.localStorage.removeItem(cartStorageKey)
    } catch {
      // Keep the in-memory cart usable if browser storage is unavailable.
    }
  }, [lines])

  async function placeOrder() {
    if (!lines.length || purchasePending.current) return null
    purchasePending.current = true
    setBuying(true)
    try {
      const order = await orderService.create(lines)
      dispatch({ type: 'purchased', lines })
      return order
    } finally {
      purchasePending.current = false
      setBuying(false)
    }
  }

  return <CartContext.Provider value={{
    lines, units, total, syncProducts, buying, placeOrder,
    addProduct: product => dispatch({ type: 'add', product }),
    setQuantity: (id, quantity) => dispatch({ type: 'quantity', id, quantity }),
    removeProduct: id => dispatch({ type: 'remove', id }),
  }}>{children}</CartContext.Provider>
}
