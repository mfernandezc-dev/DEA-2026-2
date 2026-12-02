import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './App.jsx'
import { AuthProvider } from './auth/AuthContext.jsx'
import CartProvider from './cart/CartProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider><CartProvider><App /></CartProvider></AuthProvider>
  </StrictMode>,
)
