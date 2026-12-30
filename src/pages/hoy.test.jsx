// @vitest-environment jsdom
// Pantalla Hoy: tarjeta del mes, "Continuar inspección" y filas de estado.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, button, click } from '../test/dom'

const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })) })
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const ext = [
  { id: 'v', serial: 'V-1', zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: '2020-01-01' },
  { id: 'p', serial: 'P-1', zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: day(20) },
  { id: 'a', serial: 'A-1', zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: day(400) },
  { id: 'b', serial: 'A-2', zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: day(400) },
]
const item = { extinguisherId: 'a', serial: 'A-1', capacity: '5 kg', checks: {}, result: 'ok' }
let extinguishers, local, cloud, scan // scan: lo que entrega la cámara simulada
const auth = { user: { uid: 'u' }, profile: { name: 'Ana María Ruiz', role: 'inspector' }, orgId: 'EYP', org: { icaoCode: 'SKYP' }, orgName: 'El Alcaraván', sites: [], readOnly: false }

vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  doc: vi.fn(), setDoc: vi.fn(), deleteDoc: vi.fn(), serverTimestamp: vi.fn(), query: (c) => c, orderBy: vi.fn(), where: vi.fn(),
  getDocs: vi.fn(async (col) => snap(col === 'ext' ? extinguishers : col === 'rep' ? [{ id: 'r', items: [{ extinguisherId: 'a' }] }] : [])),
  getDoc: vi.fn(async (ref) => ({ exists: () => ref === 'draft' && !!cloud, data: () => cloud })),
}))
vi.mock('../firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('../lib/paths', () => ({ extinguishersCol: () => 'ext', reportsCol: () => 'rep', draftDoc: () => 'draft', orgDoc: () => 'org', orgsCol: () => 'orgs', extinguisherDoc: vi.fn(), inspectionPhotoPath: vi.fn() }))
vi.mock('../lib/inspectionStore', () => ({ loadInspection: async () => local, saveInspection: async () => {}, clearInspection: async () => {} }))
vi.mock('../lib/signerList', () => ({ loadSigners: async () => [] }))
vi.mock('html5-qrcode', () => ({ Html5Qrcode: class { start(_c, _o, onText) { scan = onText; return Promise.resolve() } stop() { return Promise.resolve() } } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))

const { encodeQRPayload } = await import('../utils/qrHelpers')
const { default: Dashboard } = await import('./Dashboard')
const { default: InspectSession } = await import('./InspectSession')
const { default: ExtinguisherList } = await import('./ExtinguisherList')

const app = async () => {
  const el = await mount(
    <MemoryRouter><Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/inspect" element={<InspectSession />} />
      <Route path="/extinguishers" element={<ExtinguisherList />} />
    </Routes></MemoryRouter>)
  await act(async () => {})
  return el
}
const resumeCard = (el) => el.querySelector('[aria-label="Continuar inspección"]')

beforeEach(() => { extinguishers = ext; local = undefined; cloud = null; auth.readOnly = false })
afterEach(cleanup)

describe('Hoy', () => {
  it('encabezado, "X / Y" y el botón fuera de la tarjeta del mes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00-05:00'), toFake: ['Date'] }) // mes en curso
    const el = await app()
    vi.useRealTimers()
    expect(el.querySelector('header').textContent).toBe('El AlcaravánSKYP · Ana · Inspector')
    const card = el.querySelector('section[aria-label^="Inspección de"]')
    expect(card.textContent).toContain('1 / 4equipos inspeccionados este mes')
    expect(card.querySelector('button')).toBeNull()
    expect(button(el, 'Nueva inspección').closest('[data-bottom-action]')).not.toBeNull()
  })
  it('sin extintores lleva al Inventario', async () => {
    extinguishers = []
    const el = await app()
    expect(el.querySelector('a[href="/extinguishers"]')).not.toBeNull()
    expect(button(el, 'Nueva inspección')).toBeUndefined()
  })
  it('modo soporte: sin inspeccionar ni continuar', async () => {
    auth.readOnly = true
    cloud = { inspected: [item] }
    const el = await app()
    expect(button(el, 'Nueva inspección')).toBeUndefined()
    expect(resumeCard(el)).toBeNull()
  })

  it.each([
    ['Vencidos', 'expired', ['V-1']],
    ['Por vencer', 'warning', ['P-1']],
    ['Al día', 'ok', ['A-1', 'A-2']],
  ])('la fila %s abre el Inventario en su pestaña', async (label, tab, serials) => {
    const el = await app()
    const card = el.querySelector(`a[href="/extinguishers?filter=${tab}"]`)
    expect(card.textContent).toBe((serials.length === 1 && label === 'Vencidos' ? 'Vencido' : label) + serials.length)
    await click(card)
    expect(el.querySelector('[role="tab"][aria-selected="true"]').textContent).toBe(label)
    for (const e of ext) expect(el.textContent.includes(e.serial)).toBe(serials.includes(e.serial))
  })
})

describe('Extintores eliminados', () => {
  const gone = { id: 'x', serial: 'X-1', zone: 'Torre', capacity: '5', capacityUnit: 'kg', expiryDate: day(-10), deleted: true }

  it('Hoy no los cuenta', async () => {
    extinguishers = [...ext, gone]
    const el = await app()
    expect(el.querySelector('section[aria-label^="Inspección de"]').textContent).toContain('1 / 4')
    expect(el.querySelector('a[href="/extinguishers?filter=expired"]').textContent).toBe('Vencido1')
  })
  it('la inspección no los lista y al escanearlo avisa', async () => {
    extinguishers = [...ext, gone]
    cloud = { inspected: [item] }
    const el = await app()
    await click(resumeCard(el))
    await act(async () => {})
    await act(async () => { await scan(encodeQRPayload('EYP', 'x')) })
    expect(el.textContent).toContain('Este extintor fue eliminado del inventario')
    expect(el.textContent).not.toContain('X-1')
  })
})

describe('Fecha de una inspección nueva', () => {
  afterEach(() => vi.useRealTimers())
  it('el 31 de diciembre a las 7:30 p. m. en Colombia es 31 de diciembre', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T19:30:00-05:00'), toFake: ['Date'] })
    const el = await mount(<MemoryRouter><InspectSession /></MemoryRouter>)
    expect(el.querySelector('input[type="date"]').value).toBe('2026-12-31')
  })
})

describe('Continuar inspección', () => {
  it('sin borrador no aparece', async () => expect(resumeCard(await app())).toBeNull())
  it.each([['la sesión guardada (drafts/{uid})', 'cloud'], ['la copia del dispositivo', 'local']])('retoma %s', async (_, where) => {
    const draft = { inspected: [item], sessionDate: '2026-01-02' }
    if (where === 'cloud') cloud = draft
    else local = draft
    const el = await app()
    expect(resumeCard(el).textContent).toContain('1 de 4 revisados')
    await click(resumeCard(el))
    await act(async () => {})
    expect(el.textContent).toContain('Escanear extintor')
    expect(el.textContent).toContain('1/4')
  })
})
