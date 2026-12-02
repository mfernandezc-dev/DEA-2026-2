import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

export async function testCredentials(role = 'CUSTOMER_A') {
  const variable = `LAB15_${role}_PASSWORD`
  let password = process.env[variable]
  if (!password) {
    const local = await readFile(new URL('../../../.runtime/phase02-local.json', import.meta.url), 'utf8')
      .catch(error => { if (error.code !== 'ENOENT') throw error })
    if (local) password = JSON.parse(local.replace(/^\uFEFF/, ''))[variable]
  }
  assert.ok(password, `Configure ${variable} before running the real API tests.`)
  return { username: `lab15-${role.toLowerCase().replaceAll('_', '-')}`, password }
}

export async function signInOnNavigation(send, origin, credentials, pathname) {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (location.origin === ${JSON.stringify(origin)} &&
        (${JSON.stringify(pathname ?? null)} === null || location.pathname === ${JSON.stringify(pathname ?? null)})) {
      import('/src/services/api.js').then(({ signIn }) => signIn(${JSON.stringify(credentials)}))
        .then(() => { window.__lab15TestLogin = true })
        .catch(() => { window.__lab15TestLogin = false })
    }
  ` })
}
