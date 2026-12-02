import { createContext, useSyncExternalStore } from 'react'
import { getAuthSnapshot, signIn, signOut, subscribeToAuth } from '../services/api.js'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const state = useSyncExternalStore(subscribeToAuth, getAuthSnapshot)
  const session = state.user ? state : null
  return <AuthContext.Provider value={{ session, expired: state.expired, signIn, signOut }}>{children}</AuthContext.Provider>
}
