// @vitest-environment jsdom
// Escritorio (desde 1024px): Hoy con su fila 2, pie del menú lateral y nada de eso en el celular.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, button, click } from '../test/dom'
import { nextExpiring } from '../utils/nextExpiring'
import { todayLabel } from '../utils/month'

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const ext = (id, over) => ({ id, serial: id, zone: 'Torre', capacity: '5', capacityUnit: 'kg', siteId: 's1', ...over })
const list = [
  ext('lejos', { expiryDate: day(400) }), ext('hoy', { expiryDate: day(0) }),
  ext('viejo', { expiryDate: '2020-01-01' }), ext('menos-viejo', { expiryDate: '2021-01-01' }),
  ext('hidro', { expiryDate: day(300), lastHydroTest: '2019-01-01', hydroIntervalYears: 5 }),
  ext('pronto', { expiryDate: day(10) }), ext('sin-fecha'),
  ext('borrado', { expiryDate: '2019-01-01', deleted: true }), ext('otra-sede', { expiryDate: '2019-01-01', siteId: 's2' }),
]
const snap = (docs) => ({ docs: docs.map(d => ({ id: d.id, data: () => d })) })
const logout = vi.fn()
const auth = { user: { uid: 'u' }, profile: { name: 'Ana María Ruiz', role: 'admin' }, orgId: 'EYP', org: { icaoCode: 'SKYP' },
  orgName: 'El Alcaraván', sites: [{ id: 's1', name: 'Terminal' }, { id: 's2', name: 'Hangar' }], readOnly: false, logout }

vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { next(snap(q === 'ext' ? list : q === 'rep' ? [{ id: 'r', date: '2026-01-05', siteId: 's1', inspectorName: 'Luis' }] : [])); return () => {} },
  getDoc: vi.fn(async () => ({ exists: () => false })), getDocs: vi.fn(async () => snap([])),
  query: (c) => c, orderBy: vi.fn(), where: vi.fn(), limit: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: () => 'ext', reportsCol: () => 'rep', draftDoc: () => 'draft', orgsCol: () => 'orgs' }))
vi.mock('../lib/pendingInspection', () => ({ loadPending: async () => null }))
vi.mock('../lib/expiryNotification', () => ({ notifyExpiry: () => {} }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))

const { default: Dashboard } = await import('./Dashboard')
const { SideNav } = await import('../components/ui/SideNav')

const screen = (desktop) => { window.matchMedia = () => ({ matches: desktop, addEventListener() {}, removeEventListener() {} }) }
const render = async (node) => { const el = await mount(<MemoryRouter>{node}</MemoryRouter>); await act(async () => {}); return el }
beforeEach(() => screen(true))
afterEach(() => { cleanup(); delete window.matchMedia })

describe('Siguientes en vencer', () => {
  it('ordena del vencido más antiguo al más lejano, con su control, sin fechas vacías', () => {
    const got = nextExpiring(list.filter(e => e.siteId === 's1' && !e.deleted), 9)
    expect(got.map(x => x.ext.id)).toEqual(['viejo', 'menos-viejo', 'hidro', 'hoy', 'pronto', 'lejos'])
    expect(got[2].check.short).toBe('Hidrost.')
  })
  it('en Hoy: 5 filas de la sede elegida, sin eliminados', async () => {
    const el = await render(<Dashboard />)
    const card = el.querySelector('section[aria-label="Siguientes en vencer"]')
    expect([...card.querySelectorAll('a[href^="/extinguishers/"]')].map(a => a.getAttribute('href').split('/')[2]))
      .toEqual(['viejo', 'menos-viejo', 'hidro', 'hoy', 'pronto'])
  })
})

describe('Hoy', () => {
  it('escritorio: título, fecha y últimos informes', async () => {
    const el = await render(<Dashboard />)
    expect(el.querySelector('header').textContent).toBe(`Hoy${todayLabel()}`)
    const reports = el.querySelector('section[aria-label="Últimos informes"]')
    expect(reports.textContent).toContain('05/01/2026TerminalLuis')
    expect(reports.querySelector('[aria-label="Descargar PDF del 05/01/2026"]')).not.toBeNull()
  })
  it('celular: ni título "Hoy" ni fila 2', async () => {
    screen(false)
    const el = await render(<Dashboard />)
    expect(el.querySelector('header h1').textContent).toBe('El Alcaraván')
    expect(el.querySelector('section[aria-label="Siguientes en vencer"]')).toBeNull()
    expect(el.querySelector('section[aria-label="Últimos informes"]')).toBeNull()
  })
  it('la fecha es la de Colombia', () => expect(todayLabel(new Date('2026-12-31T02:00:00Z'))).toBe('Miércoles 30 de diciembre'))
})

describe('Pie del menú lateral', () => {
  it('muestra al usuario y cierra sesión tras confirmar', async () => {
    const el = await render(<SideNav />)
    expect(el.textContent).toContain('SKYP')
    expect(el.textContent).toContain('AnaAdmin')
    await click(el.querySelector('[aria-label="Cerrar sesión"]'))
    expect(logout).not.toHaveBeenCalled()
    await click(button(el, 'Salir'))
    expect(logout).toHaveBeenCalledOnce()
  })
})
