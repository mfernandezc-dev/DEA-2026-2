export function loginFor(destination) {
  return '/login?' + new URLSearchParams({ next: destination })
}

export function getReturnPath(search) {
  const destination = new URLSearchParams(search).get('next')
  return /^\/(orders|checkout|quiz|products\/(new|[1-9]\d*\/edit))\/?(?:\?|$)/.test(destination ?? '') ? destination : '/'
}
