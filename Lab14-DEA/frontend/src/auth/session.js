export const sessionStorageKey = 'lab14-dea:auth'

let session

export function parseSession(value) {
  const { user, token } = value ?? {}
  if (!Number.isSafeInteger(user?.id) || typeof user.username !== 'string' ||
      !user.username.trim() || typeof token !== 'string' || !token.trim()) return null
  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      first_name: typeof user.first_name === 'string' ? user.first_name : '',
      last_name: typeof user.last_name === 'string' ? user.last_name : '',
      is_staff: user.is_staff === true,
    },
  }
}

export function getAuthSession() {
  if (session === undefined) {
    try {
      session = parseSession(JSON.parse(window.localStorage.getItem(sessionStorageKey)))
    } catch {
      session = null
    }
  }
  return session
}

export function saveAuthSession(value) {
  session = value
  try {
    if (value) window.localStorage.setItem(sessionStorageKey, JSON.stringify(value))
    else window.localStorage.removeItem(sessionStorageKey)
  } catch {
    // The current tab can still use the session if storage is unavailable.
  }
}

export function getDisplayName(user) {
  return [user.first_name.trim(), user.last_name.trim()].filter(Boolean).join(' ') || user.username
}
