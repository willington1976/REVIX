import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const headers = Object.fromEntries(
  JSON.parse(readFileSync('vercel.json', 'utf8')).headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]),
)

describe('cabeceras de seguridad (vercel.json)', () => {
  it('trae las cuatro cabeceras pedidas', () => {
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Referrer-Policy']).toBeTruthy()
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['Permissions-Policy']).toContain('camera=(self)') // escáner QR
  })
  it('la CSP se aplica, no solo se reporta (orígenes: csp.test.js)', () => {
    expect(headers['Content-Security-Policy']).toBeTruthy()
    expect(headers['Content-Security-Policy-Report-Only']).toBeUndefined()
  })
})

describe('CI (.github/workflows/ci.yml)', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  it('corre en push y PR con Node 22, npm ci, lint, test y build', () => {
    for (const s of ['push:', 'pull_request:', 'node-version: 22', 'npm ci', 'npm run lint', 'npm test', 'npm run build']) expect(ci).toContain(s)
  })
  it('corre las pruebas de reglas con Java y el emulador', () => {
    expect(ci).toContain('setup-java')
    expect(ci).toContain('npm run test:rules')
  })
})

describe('App Check', () => {
  it('las callable solo lo exigen con ENFORCE_APP_CHECK=true', () => {
    const src = readFileSync('functions/index.js', 'utf8')
    expect(src).toContain("enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true'")
    expect(src.match(/onCall\(options, /g)).toHaveLength(10)
    // deleteOrganization: mismas opciones (App Check incluido) y más tiempo.
    expect(src).toContain('const longOptions = { ...options, timeoutSeconds: 540 }')
    expect(src.match(/onCall\(longOptions, /g)).toHaveLength(1)
  })
})
