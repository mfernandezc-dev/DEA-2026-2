import { parseSession } from '../auth/session.js'
import api, { getApiErrorMessage } from './api.js'

const authService = {
  async login({ username, password }, config) {
    const { data } = await api.post('auth/login/', { username, password }, config)
    const session = parseSession(data)
    if (!session) throw new Error('Invalid login response.')
    return session
  },
}

const translations = new Map([
  ['Invalid username or password.', 'Usuario o contraseña incorrectos.'],
  ['This field is required.', 'Este campo es obligatorio.'],
  ['This field may not be blank.', 'Este campo es obligatorio.'],
])

export function getLoginError(error) {
  const data = error.response?.data
  if (error.response?.status === 400) {
    const fields = {}
    for (const name of ['username', 'password']) {
      const message = data?.[name]?.[0]
      if (typeof message === 'string') fields[name] = translations.get(message) ?? 'Revisa el valor ingresado.'
    }
    if (Object.keys(fields).length) return { fields }
  }
  return {
    message: translations.get(data?.detail) ??
      getApiErrorMessage(error, 'No se pudo iniciar sesión. Vuelve a intentarlo.'),
  }
}

export default authService
