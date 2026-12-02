import axios from 'axios'
import { getAuthSession } from '../auth/session.js'

const baseURL = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8001/api/'

const api = axios.create({
  baseURL: `${baseURL.replace(/\/+$/, '')}/`,
  timeout: 10000,
  headers: { Accept: 'application/json' },
})

const trustedBaseURL = api.defaults.baseURL

api.interceptors.request.use(config => {
  const token = config.requiresAuth && getAuthSession()?.token
  if (token) {
    const base = new URL(trustedBaseURL, globalThis.location?.origin)
    const target = new URL(api.getUri(config), base)
    if (target.origin === base.origin && target.pathname.startsWith(base.pathname)) {
      config.headers.set('Authorization', `Token ${token}`)
    }
  }
  return config
})

export const isRequestCanceled = axios.isCancel

// Keep the original AxiosError so existing handlers and cancellation still work.
export function getApiErrorMessage(error, fallback = 'No se pudo completar la solicitud.') {
  if (isRequestCanceled(error)) return 'Solicitud cancelada.'
  if (error.code === 'ECONNABORTED') return 'El servidor tardó demasiado en responder.'
  if (error.isAxiosError && !error.response) return 'No se pudo conectar con el servidor.'
  if (typeof error.response?.data?.detail === 'string') return error.response.data.detail
  return fallback
}

export default api
