import { useSyncExternalStore } from 'react'

const subscribe = listener => {
  window.addEventListener('popstate', listener)
  return () => window.removeEventListener('popstate', listener)
}

export function useRouteLocation() {
  return useSyncExternalStore(subscribe, () => window.location.pathname + window.location.search)
}

export function navigate(to, { replace = false } = {}) {
  const method = replace ? 'replaceState' : 'pushState'
  window.history[method](null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
