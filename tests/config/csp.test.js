// La CSP debe permitir todo origen que usa el código. Los de los SDK no aparecen como texto en
// src/, así que se declaran por paquete importado: un import nuevo sin declarar hace fallar la prueba.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const csp = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers
  .find(h => h.key === 'Content-Security-Policy').value
const directives = Object.fromEntries(csp.split(';').map(d => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]))

function allows(directive, url) {
  const u = new URL(url)
  return (directives[directive] ?? directives['default-src']).some((source) => {
    const m = /^(https?):\/\/([^/]+)(\/.*)?$/.exec(source)
    if (!m) return false
    const [, scheme, host, path] = m
    const hostOk = host.startsWith('*.') ? u.hostname.endsWith(host.slice(1)) : u.hostname === host
    return u.protocol === `${scheme}:` && hostOk && (!path || u.pathname.startsWith(path))
  })
}

const sw = readFileSync('public/firebase-messaging-sw.js', 'utf8')
const projectId = /projectId: "([^"]+)"/.exec(sw)[1]
const recaptcha = {
  'script-src': ['https://www.google.com/recaptcha/enterprise.js', 'https://www.gstatic.com/recaptcha/releases/x/recaptcha__es.js'],
  'frame-src': ['https://www.google.com/recaptcha/enterprise/anchor', 'https://recaptcha.google.com/recaptcha/enterprise/anchor'],
  'connect-src': ['https://www.google.com/recaptcha/enterprise/clr'],
}
const storage = ['https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg']
const SDK = {
  'firebase/app': {},
  'firebase/app-check': { ...recaptcha, 'connect-src': [...recaptcha['connect-src'], 'https://content-firebaseappcheck.googleapis.com/v1'] },
  'firebase/auth': { 'connect-src': ['https://identitytoolkit.googleapis.com/v1', 'https://securetoken.googleapis.com/v1'] },
  'firebase/firestore': { 'connect-src': ['https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen'] },
  'firebase/storage': { 'connect-src': storage, 'img-src': storage },
  'firebase/functions': { 'connect-src': [`https://us-central1-${projectId}.cloudfunctions.net/createOrgUser`] },
  'firebase/messaging': { 'connect-src': ['https://firebaseinstallations.googleapis.com/v1', 'https://fcmregistrations.googleapis.com/v1'] },
  '@sentry/react': { 'connect-src': ['https://o1.ingest.us.sentry.io/api/1/envelope/', 'https://o1.ingest.de.sentry.io/api/1/envelope/'] },
}

const captcha = ['www.google.com/recaptcha/x', 'www.recaptcha.net/recaptcha/x']
const fotos = ['firebasestorage.googleapis.com/x', 'storage.googleapis.com/x']
const PRODUCTION = {
  'img-src': fotos,
  'connect-src': [
    ...fotos, ...captcha,
    'firestore.googleapis.com/x', 'identitytoolkit.googleapis.com/x', 'securetoken.googleapis.com/x',
    'firebaseinstallations.googleapis.com/x', 'fcmregistrations.googleapis.com/x',
    'content-firebaseappcheck.googleapis.com/x', 'firebaseappcheck.googleapis.com/x',
    `us-central1-${projectId}.cloudfunctions.net/x`, 'o1.ingest.us.sentry.io/x', 'o1.ingest.de.sentry.io/x',
  ],
  'script-src': [...captcha, 'www.gstatic.com/recaptcha/x'],
  'frame-src': [...captcha, 'recaptcha.google.com/recaptcha/x'],
}

// URLs escritas en el código que no se cargan como recurso
const NOT_LOADED = [
  'http://127.0.0.1:9099',            // emulador de Auth (solo desarrollo)
  'https://revix-sooty.vercel.app',   // el clic en la notificación navega allí
]

const files = [
  'index.html',
  ...readdirSync('public').filter(f => f.endsWith('.js')).map(f => `public/${f}`),
  ...readdirSync('src', { recursive: true }).map(f => `src/${f.replaceAll('\\', '/')}`)
    .filter(f => /\.(jsx?|css)$/.test(f) && !/\.test\.|^src\/test\//.test(f)),
]
const code = files.map(f => readFileSync(f, 'utf8')).join('\n')

describe('CSP (vercel.json)', () => {
  const imported = [...new Set([...code.matchAll(/(?:from |import\()'((?:firebase|@sentry)\/[\w-]+)'/g)].map(m => m[1]))]

  it('cubre los SDK que importa la app', () => {
    expect(imported.length).toBeGreaterThan(5)
    for (const pkg of imported) {
      expect(SDK[pkg], `declara los orígenes de ${pkg} en esta prueba`).toBeDefined()
      for (const [directive, urls] of Object.entries(SDK[pkg])) {
        for (const url of urls) expect(allows(directive, url), `${directive} bloquea ${url} (${pkg})`).toBe(true)
      }
    }
  })

  it('cubre los importScripts del service worker de notificaciones', () => {
    const urls = [...sw.matchAll(/importScripts\('([^']+)'\)/g)].map(m => m[1])
    expect(urls).toHaveLength(2)
    for (const url of urls) expect(allows('script-src', url), url).toBe(true)
  })

  it('no hay otras URLs externas sin revisar en el código', () => {
    const urls = [...code.matchAll(/https?:\/\/[^\s'"`<>)]+/g)].map(m => m[0])
    const unknown = urls.filter(u => !u.startsWith('http://www.w3.org/') && !NOT_LOADED.includes(u)
      && !Object.keys(directives).some(d => allows(d, u)))
    expect(unknown).toEqual([])
  })

  // Lista fija de producción: el emulador usa 127.0.0.1 y no delata un dominio que falte.
  it.each(Object.entries(PRODUCTION))('%s permite los dominios de producción', (directive, hosts) => {
    for (const host of hosts) expect(allows(directive, `https://${host}`), `${directive} bloquea ${host}`).toBe(true)
  })

  it('permite el service worker y workers blob:', () => {
    expect(directives['worker-src']).toEqual(["'self'", 'blob:'])
  })

  it('permite fotos y QR locales y no afloja los scripts', () => {
    expect(directives['img-src']).toEqual(expect.arrayContaining(['data:', 'blob:']))
    expect(directives['script-src']).not.toContain("'unsafe-inline'")
    expect(directives['script-src']).not.toContain("'unsafe-eval'")
    expect(directives['object-src']).toEqual(["'none'"])
    expect(csp).not.toMatch(/(^|\s)(\*|https:)(\s|;|$)/)
  })
})
