// @vitest-environment jsdom
// Estados de la tarjeta del mes, contador, chulo de una sola vez, reducción de movimiento y manifest.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup } from '../test/dom'
import { completedOn, monthState } from '../utils/month'
import { closeRow, vibrate, ERROR_PULSE } from '../lib/motion'
import { Odometer } from '../components/ui/Odometer'

const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })) })
const ext = ['a', 'b'].map(id => ({ id, serial: id, zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: '2099-01-01' }))
let reports
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async (col) => snap(col === 'ext' ? ext : reports)), getDoc: vi.fn(async () => ({ exists: () => false })),
  query: (c) => c, where: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: () => 'ext', reportsCol: () => 'rep', draftDoc: () => 'draft', orgsCol: () => 'orgs' }))
vi.mock('../lib/pendingInspection', () => ({ loadPending: async () => null }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'u' }, profile: { role: 'inspector' }, orgId: 'EYP', orgName: 'Org', sites: [] }) }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))
const { default: Dashboard } = await import('./Dashboard')

const report = (date, ...ids) => ({ id: date, date, items: ids.map(extinguisherId => ({ extinguisherId })) })
const card = async (day) => {
  vi.useFakeTimers({ now: new Date(`2026-12-${day}T12:00:00-05:00`), toFake: ['Date'] })
  const el = await mount(<MemoryRouter><Dashboard /></MemoryRouter>)
  await act(async () => {})
  return el.querySelector('section[aria-label^="Inspección de"]')
}
const reduce = () => vi.stubGlobal('matchMedia', () => ({ matches: true }))

beforeEach(() => { reports = []; localStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('estado del mes', () => {
  it('en curso', async () => {
    const c = await card('10')
    expect(c.textContent).toContain('Faltan 21 días')
    expect(c.textContent).toContain('equipos inspeccionados este mes')
    expect(c.textContent).not.toContain('por inspeccionar')
  })
  it.each([['28', 'Faltan 3 días'], ['29', 'Faltan 2 días'], ['30', 'Falta 1 día'], ['31', 'Último día']])('últimos días: %s → %s', async (day, label) => {
    reports = [report('2026-12-05', 'a')]
    const c = await card(day)
    expect(c.textContent).toContain(label)
    expect(c.textContent).toContain('Falta 1 equipo por inspeccionar')
    expect(c.querySelector('p.text-yellow-num')).not.toBeNull()
  })
  it('completada: fecha del informe con el que se llegó a Y, enlace y chulo animado una sola vez', async () => {
    reports = [report('2026-12-20', 'a'), report('2026-12-12', 'b'), report('2026-12-03', 'a')]
    const c = await card('28')
    expect(c.textContent).toContain('Inspección de diciembre completa')
    expect(c.textContent).toContain('Terminada el 12/12/2026')
    expect(c.querySelector('a[href="/reports?mes=2026-12"]').textContent).toContain('Ver informes del mes')
    expect(c.className).toContain('border-green-line')
    expect(c.querySelector('path.draw')).not.toBeNull()
    cleanup()
    expect((await card('28')).querySelector('path.draw')).toBeNull()
  })
  it('X = Y y X > Y completan; Y = 0 no cuenta', () => {
    expect(monthState({ done: 4, total: 4 }, 10)).toBe('done')
    expect(monthState({ done: 5, total: 4 }, 10)).toBe('done')
    expect(monthState({ done: 0, total: 0 }, 10)).toBe('open')
    expect(monthState({ done: 0, total: 0 }, 1)).toBe('open')
    expect(monthState({ done: 3, total: 4 }, 3)).toBe('last')
    expect(monthState({ done: 3, total: 4 }, 4)).toBe('open')
    expect(completedOn(ext, [report('2026-12-01', 'a')])).toBeNull()
  })
})

describe('movimiento', () => {
  const counter = async (first) => {
    const el = document.body.appendChild(document.createElement('div'))
    const root = createRoot(el)
    const set = (v) => act(async () => root.render(<Odometer id={`t${first}`} value={v} />))
    await set(first)
    return { el, set, done: () => { act(() => root.unmount()); el.remove() } }
  }
  it('el contador solo gira cuando el valor cambia', async () => {
    const c = await counter(3)
    expect(c.el.querySelector('.odo')).toBeNull()
    await c.set(3)
    expect(c.el.querySelector('.odo')).toBeNull()
    await c.set(4)
    expect(c.el.querySelector('.odo-up .odo > span').dataset.from).toBe('3')
    expect(c.el.textContent).toBe('4')
    c.done()
  })
  it('con reducción de movimiento no gira, no vibra y la fila se quita sin animar', async () => {
    reduce()
    const spy = vi.fn()
    vi.stubGlobal('navigator', { vibrate: spy })
    const c = await counter(7)
    await c.set(8)
    expect(c.el.querySelector('.odo')).toBeNull()
    c.done()
    vibrate(ERROR_PULSE)
    expect(spy).not.toHaveBeenCalled()
    const animate = vi.fn(), remove = vi.fn()
    closeRow({ animate, style: {} }, remove)
    expect(animate).not.toHaveBeenCalled()
    expect(remove).toHaveBeenCalled()
    expect(readFileSync('src/styles/tokens.css', 'utf8')).toMatch(/prefers-reduced-motion: reduce\) \{\s*\* \{ animation: none !important; transition: none !important; \}/)
  })
  it('vibra donde existe la API y sin ella no falla', () => {
    const spy = vi.fn()
    vi.stubGlobal('navigator', { vibrate: spy })
    vibrate(30)
    expect(spy).toHaveBeenCalledWith(30)
    vi.stubGlobal('navigator', {})
    expect(() => vibrate(30)).not.toThrow()
  })
})

describe('manifest e íconos', () => {
  const config = readFileSync('vite.config.js', 'utf8')
  it('colores nuevos e íconos any y maskable', () => {
    expect(config).toContain("theme_color: '#FFFFFF'")
    expect(config).toContain("background_color: '#F3F4F6'")
    for (const [file, purpose] of [['pwa-192x192', 'any'], ['pwa-512x512', 'any'], ['pwa-maskable-512', 'maskable']]) {
      expect(config).toMatch(new RegExp(`${file}\\.png'[^}]*purpose: '${purpose}'`))
    }
    expect(readFileSync('index.html', 'utf8')).toContain('<meta name="theme-color" content="#FFFFFF" />')
  })
})
