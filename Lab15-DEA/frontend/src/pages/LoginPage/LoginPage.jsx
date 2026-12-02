import { useContext, useEffect, useRef, useState } from 'react'
import { AuthContext } from '../../auth/AuthContext.jsx'
import { getLoginError } from '../../services/authService.js'

export default function LoginPage({ returnPath }) {
  const { signIn, expired } = useContext(AuthContext)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [pending, setPending] = useState(false)
  const request = useRef(null)

  useEffect(() => () => request.current?.abort(), [])

  async function submit(event) {
    event.preventDefault()
    if (request.current) return
    const fields = {}
    if (!username.trim()) fields.username = 'Introduce tu usuario.'
    if (!password) fields.password = 'Introduce tu contraseña.'
    if (Object.keys(fields).length) {
      setErrors({ fields })
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setErrors({})
    try {
      await signIn({ username: username.trim(), password }, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) setErrors(getLoginError(error))
    } finally {
      request.current = null
      if (!controller.signal.aborted) {
        setPassword('')
        setPending(false)
      }
    }
  }

  const usernameError = errors.fields?.username
  const passwordError = errors.fields?.password
  return <section className="ts-editor ts-login" aria-labelledby="login-title">
    <h1 id="login-title">Iniciar sesión<span>.</span></h1>
    {expired && <p className="ts-page-description" role="status">Tu sesión expiró. Vuelve a ingresar para continuar.</p>}
    {returnPath !== '/' && <p className="ts-page-description">
      {returnPath.startsWith('/orders') ? 'Inicia sesión para ver tus pedidos.' :
        returnPath.startsWith('/checkout') ? 'Inicia sesión para confirmar la compra.' :
          returnPath.startsWith('/quiz') ? 'Inicia sesión para acceder a los exámenes.' :
          'Inicia sesión con una cuenta de personal para administrar el catálogo.'}
    </p>}
    <form className="ts-login-form" onSubmit={submit} noValidate>
      {errors.message && <p className="ts-login-error" role="alert">{errors.message}</p>}
      <div className="ts-field">
        <label htmlFor="login-username">Usuario</label>
        <input id="login-username" name="username" autoComplete="username" maxLength={150}
          required disabled={pending} value={username} onChange={event => setUsername(event.target.value)}
          aria-invalid={Boolean(usernameError)} aria-describedby={usernameError ? 'login-username-error' : undefined} />
        {usernameError && <p id="login-username-error" className="ts-field-error" role="alert">{usernameError}</p>}
      </div>
      <div className="ts-field">
        <label htmlFor="login-password">Contraseña</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password"
          required disabled={pending} value={password} onChange={event => setPassword(event.target.value)}
          aria-invalid={Boolean(passwordError)} aria-describedby={passwordError ? 'login-password-error' : undefined} />
        {passwordError && <p id="login-password-error" className="ts-field-error" role="alert">{passwordError}</p>}
      </div>
      <button className="ts-button ts-primary" type="submit" disabled={pending}>
        {pending ? 'Ingresando…' : 'Ingresar'}
      </button>
    </form>
  </section>
}
