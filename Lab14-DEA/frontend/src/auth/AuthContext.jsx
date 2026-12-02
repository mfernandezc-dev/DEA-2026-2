import { createContext, useState } from 'react'
import authService from '../services/authService.js'
import { getAuthSession, saveAuthSession } from './session.js'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(getAuthSession)

  async function signIn(credentials, signal) {
    const authenticated = await authService.login(credentials, { signal })
    if (signal?.aborted) return
    saveAuthSession(authenticated)
    setSession(authenticated)
  }

  function signOut() {
    saveAuthSession(null)
    setSession(null)
  }

  return <AuthContext.Provider value={{ session, signIn, signOut }}>{children}</AuthContext.Provider>
}
