import { describe, it, expect, vi, afterEach } from 'vitest'
import * as Sentry from '@sentry/react'
import { initMonitoring, scrubEvent } from './monitoring'

vi.mock('@sentry/react', () => ({ init: vi.fn(), captureException: vi.fn(), browserTracingIntegration: vi.fn() }))
afterEach(() => vi.unstubAllEnvs())

describe('monitoreo (Sentry)', () => {
  it('sin VITE_SENTRY_DSN no se inicia', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')
    initMonitoring()
    expect(Sentry.init).not.toHaveBeenCalled()
  })

  it('con DSN inicia sin datos personales y con muestreo bajo', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://k@o1.ingest.us.sentry.io/1')
    vi.stubGlobal('window', { location: { hostname: 'revix-pruebas.vercel.app' } })
    initMonitoring()
    const opts = Sentry.init.mock.calls[0][0]
    expect(opts).toMatchObject({ sendDefaultPii: false, environment: 'pruebas' })
    expect(opts.tracesSampleRate).toBeLessThanOrEqual(0.1)
    expect(opts.beforeBreadcrumb({})).toBeNull()
    vi.unstubAllGlobals()
  })

  it('quita correos, tokens de URL, imágenes, usuario y extras', () => {
    const out = JSON.stringify(scrubEvent({
      message: 'falló ana.perez@empresa.com.co',
      user: { email: 'ana@x.com' },
      extra: { __serialized__: { name: 'Ana Pérez' } },
      exception: { values: [{ value: 'no cargó https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media&token=secreto' }] },
      spans: [{ description: 'data:image/jpeg;base64,AAAA', data: { 'lcp.element': 'img[alt="Ana"]' } }],
    }))
    expect(out).not.toMatch(/ana|Ana|secreto|AAAA/)
    expect(out).toContain('o/a.jpg')
  })
})
