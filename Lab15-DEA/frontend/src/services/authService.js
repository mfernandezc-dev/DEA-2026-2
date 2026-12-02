import { getApiErrorMessage } from './api.js'

const translations = new Map([
  ['This field is required.', 'Este campo es obligatorio.'],
  ['This field may not be blank.', 'Este campo es obligatorio.'],
])

export function getLoginError(error) {
  const data = error.response?.data
  if (error.response?.status === 401) return { message: 'Usuario o contraseña incorrectos.' }
  if (error.response?.status === 429) return { message: 'Demasiados intentos. Espera antes de volver a ingresar.' }
  if (error.response?.status === 400) {
    const fields = {}
    for (const name of ['username', 'password']) {
      const message = data?.[name]?.[0]
      if (typeof message === 'string') fields[name] = translations.get(message) ?? 'Revisa el valor ingresado.'
    }
    if (Object.keys(fields).length) return { fields }
  }
  return {
    message: getApiErrorMessage(error, 'No se pudo iniciar sesión. Vuelve a intentarlo.'),
  }
}
