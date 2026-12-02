import axios from 'axios'
import { parseUser } from '../auth/session.js'

const baseURL = import.meta.env?.VITE_API_BASE_URL ||
  (typeof process !== 'undefined' && process.env.VITE_API_BASE_URL) || 'http://127.0.0.1:8015/api/'

const api = axios.create({
  baseURL: `${baseURL.replace(/\/+$/, '')}/`,
  timeout: 10000,
  headers: { Accept: 'application/json' },
})

const trustedBaseURL = api.defaults.baseURL
const trustedBase = new URL(trustedBaseURL, globalThis.location?.origin)
const tokenPaths = new Set(['token', 'token/refresh'].flatMap(path => [
  new URL(path, trustedBase).pathname, new URL(path + '/', trustedBase).pathname,
]))
const listeners = new Set()
let snapshot = { user: null, expired: false }
let access
let refresh
let generation = 0
let revision = 0
let loginAttempt = 0
let refreshPending

// Drop credentials left by the authentication implementation from the previous lab.
try { globalThis.localStorage?.removeItem('lab15-dea:auth') } catch { /* Storage can be unavailable. */ }

export const getAuthSnapshot = () => snapshot

export function subscribeToAuth(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function setSession(user, pair, expired = false) {
  generation += 1
  revision = 0
  refreshPending = undefined
  access = pair?.access
  refresh = pair?.refresh
  snapshot = { user, expired }
  for (const listener of listeners) listener()
}

export function signOut() {
  loginAttempt += 1
  setSession(null)
}

const validToken = value => typeof value === 'string' && value.trim().length > 0

export async function signIn({ username, password }, signal) {
  const attempt = ++loginAttempt
  const { data } = await api.post('token/', { username, password }, { baseURL: trustedBaseURL, signal })
  if (signal?.aborted || attempt !== loginAttempt) return
  const user = parseUser(data?.user)
  if (!user || !validToken(data.access) || !validToken(data.refresh)) throw new Error('Invalid login response.')
  setSession(user, data)
}

api.interceptors.request.use(config => {
  config.headers.delete('Authorization')
  if (config.authRetried && config.authGeneration !== generation) throw new axios.CanceledError()
  config.authGeneration = undefined
  if (access && config.requiresAuth) {
    const target = new URL(api.getUri(config), trustedBase)
    if (target.origin === trustedBase.origin && target.pathname.startsWith(trustedBase.pathname) &&
        !tokenPaths.has(target.pathname)) {
      config.headers.set('Authorization', `Bearer ${access}`)
      config.authGeneration = generation
      config.authRevision = revision
    }
  }
  return config
}, undefined, { synchronous: true })

function renew(currentGeneration) {
  if (refreshPending) return refreshPending
  const pending = api.post('token/refresh/', { refresh }, { baseURL: trustedBaseURL })
    .then(({ data }) => {
      if (currentGeneration !== generation) return false
      if (!validToken(data?.access) || (data.refresh !== undefined && !validToken(data.refresh))) {
        throw new Error('Invalid refresh response.')
      }
      access = data.access
      refresh = data.refresh ?? refresh
      revision += 1
      return true
    })
    .catch(() => {
      if (currentGeneration === generation) setSession(null, undefined, true)
      return false
    })
    .finally(() => {
      if (refreshPending === pending) refreshPending = undefined
    })
  refreshPending = pending
  return pending
}

function requestError(error) {
  // Keep error handling and field validation without passing credentials or request headers to React.
  if (axios.isCancel(error)) return new axios.CanceledError()
  if (!axios.isAxiosError(error)) return error
  const safe = new axios.AxiosError('API request failed.', error.code)
  if (error.response) safe.response = { status: error.response.status, data: error.response.data }
  return safe
}

api.interceptors.response.use(response => {
  if (response.config?.authGeneration !== undefined && response.config.authGeneration !== generation) {
    throw new axios.CanceledError()
  }
  response.config?.headers?.delete('Authorization')
  return response
}, async error => {
  const config = error.config
  const sentGeneration = config?.authGeneration
  if (sentGeneration === undefined) throw requestError(error)
  if (sentGeneration !== generation || config.signal?.aborted) throw new axios.CanceledError()
  if (error.response?.status !== 401) throw requestError(error)
  if (config.authRetried) {
    if (config.authRevision === revision) setSession(null, undefined, true)
    throw requestError(error)
  }
  if (config.authRevision === revision && !await renew(sentGeneration)) throw requestError(error)
  if (sentGeneration !== generation || config.signal?.aborted) throw new axios.CanceledError()
  return api.request({ ...config, authRetried: true })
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
