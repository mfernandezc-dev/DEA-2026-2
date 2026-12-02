export function parseUser(user) {
  if (!Number.isSafeInteger(user?.id) || typeof user.username !== 'string' ||
      !user.username.trim()) return null
  return {
    id: user.id,
    username: user.username,
    first_name: typeof user.first_name === 'string' ? user.first_name : '',
    last_name: typeof user.last_name === 'string' ? user.last_name : '',
    is_staff: user.is_staff === true,
  }
}

export function getDisplayName(user) {
  return [user.first_name.trim(), user.last_name.trim()].filter(Boolean).join(' ') || user.username
}
