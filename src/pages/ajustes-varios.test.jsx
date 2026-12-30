// @vitest-environment jsdom
// Caché primero (ficha, perfil, organización y sedes), avisos que no bloquean, filtro por mes y sedes en Hoy.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, click, type, button } from '../test/dom'

const listeners = {} // ref -> entrega un snapshot
let authCallback, auth
vi.mock('firebase/firestore', () => ({
  onSnapshot: (ref, _o, next) => { listeners[ref] = next; return () => {} },
  getDocs: vi.fn(async () => ({ docs: [] })), getDoc: vi.fn(), doc: vi.fn(() => ({ id: 'nuevo' })), collection: vi.fn(),
  query: vi.fn((c) => c), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn(), serverTimestamp: vi.fn(), writeBatch: vi.fn(), deleteField: vi.fn(),
}))
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_a, cb) => { authCallback = cb; return () => {} }, signInWithEmailAndPassword: vi.fn(), signOut: vi.fn() }))
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytes: vi.fn(), getDownloadURL: vi.fn() }))
vi.mock('../firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('../lib/paths', () => ({
  userDoc: () => 'user', orgDoc: () => 'org', sitesCol: () => 'sites', extinguisherDoc: () => 'ficha',
  extinguishersCol: () => 'extinguishers', reportsCol: () => 'reports', draftDoc: () => 'draft', orgsCol: () => 'orgs', purgedDoc: () => 'purged',
}))
vi.mock('../lib/photoSync', () => ({ startPhotoSync: () => () => {}, syncPhotos: vi.fn() }))
vi.mock('../lib/templates', () => ({ formatSource: async () => ({}), reportBranding: async () => ({}) }))
vi.mock('../utils/branding', () => ({ loadOrgBranding: async () => ({}) }))
vi.mock('../lib/pendingInspection', () => ({ loadPending: async () => null }))
vi.mock('../lib/extinguisherWrite', () => ({ writeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/offlineWrite', () => ({ commit: (p) => p }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('qrcode.react', () => ({ QRCodeCanvas: () => null }))
const real = await vi.importActual('../contexts/AuthContext')
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))

const { writeExtinguisher } = await import('../lib/extinguisherWrite')
const { default: ExtinguisherDetail } = await import('./ExtinguisherDetail')
const { default: ExtinguisherForm } = await import('./ExtinguisherForm')
const { default: Reports } = await import('./Reports')
const { default: Dashboard } = await import('./Dashboard')

const one = (data, fromCache = true) => ({ id: 'e1', exists: () => true, data: () => data, metadata: { fromCache } })
const list = (items, fromCache = false) => ({ docs: items.map(d => ({ id: d.id, data: () => d })), metadata: { fromCache } })
const emit = (ref, snap) => act(async () => listeners[ref](snap))
const byLabel = (el, text) => [...el.querySelectorAll('label')].find(l => l.textContent === text).parentElement.querySelector('input, select')
const ext = { id: 'e1', serial: 'Y-1', zone: 'Torre', exactLocation: 'Hall', type: 'co2', capacity: '5', capacityUnit: 'lb', expiryDate: '2030-01-05', hydroIntervalYears: 5 }

beforeEach(() => {
  auth = { user: { uid: 'u' }, profile: { name: 'Ana', role: 'admin' }, orgId: 'EYP', org: {}, orgName: 'Org', sites: [], readOnly: false }
  for (const k of Object.keys(listeners)) delete listeners[k]
})
afterEach(cleanup)

describe('caché primero', () => {
  const ficha = () => mount(<MemoryRouter initialEntries={['/e/e1']}><Routes><Route path="/e/:id" element={<ExtinguisherDetail />} /></Routes></MemoryRouter>)

  it('la ficha se ve desde la caché y se actualiza con el servidor', async () => {
    const el = await ficha()
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull()
    await emit('ficha', one(ext))
    expect(el.textContent).toContain('Hall')
    expect(el.textContent).toContain('Próxima recarga (vence)05/01/2030')
    await emit('ficha', one({ ...ext, exactLocation: 'Muelle' }, false))
    expect(el.textContent).toContain('Muelle')
  })
  it('lo que llega mientras se edita no se revierte al guardar', async () => {
    const el = await ficha()
    await emit('ficha', one(ext))
    await click(button(el, 'Editar datos'))
    expect(el.textContent).toContain('Próxima recarga (vence)')
    await emit('ficha', one({ ...ext, zone: 'Bodega' }, false))
    await type(byLabel(el, 'Ubicación exacta'), 'Puerta 3')
    await click(button(el, 'Guardar cambios'))
    const [, , before, patch] = writeExtinguisher.mock.calls[0]
    expect(before.zone).toBe('Torre') // se compara con lo que se abrió: la zona no cambió, no se escribe
    expect(patch.zone).toBe('Torre')
  })
  it('perfil, organización y sedes salen de la caché', async () => {
    const Probe = () => {
      const a = real.useAuth()
      return <p>{[a.profile?.name, a.orgName, a.sites.map(s => s.name).join('+'), a.sitesLoading ? 'cargando' : 'listo'].join('|')}</p>
    }
    const el = await mount(<real.AuthProvider><Probe /></real.AuthProvider>)
    await act(async () => { authCallback({ uid: 'u' }) })
    await emit('user', { exists: () => true, data: () => ({ name: 'Ana', role: 'admin', orgId: 'EYP' }), metadata: { fromCache: true } })
    expect(el.textContent).toBe('Ana|||cargando')
    await emit('org', { id: 'EYP', exists: () => true, data: () => ({ name: 'El Alcaraván' }), metadata: { fromCache: true } })
    await emit('sites', list([{ id: 'n', name: 'Norte' }, { id: 'x', name: 'Vieja', active: false }], true))
    expect(el.textContent).toBe('Ana|El Alcaraván|Norte|listo')
    await emit('user', { exists: () => true, data: () => ({ name: 'Ana María', role: 'admin', orgId: 'EYP' }), metadata: { fromCache: false } })
    expect(el.textContent).toContain('Ana María')
  })
  it('Hoy no muestra el total de todas las sedes antes de tenerlas', async () => {
    auth.sitesLoading = true
    const el = await mount(<MemoryRouter><Dashboard /></MemoryRouter>)
    await emit('extinguishers', list([ext]))
    await emit('reports', list([]))
    expect(el.querySelector('[role="progressbar"]')).toBeNull()
  })
})

describe('avisos en el formulario manual', () => {
  it('mismos textos que la importación y no impiden guardar', async () => {
    const el = await mount(<MemoryRouter><ExtinguisherForm /></MemoryRouter>)
    await type(el.querySelector('[placeholder="EXT-001"]'), 'y-9')
    await type(byLabel(el, 'Tipo *'), 'pqs_abc')
    await type(byLabel(el, 'Unidad'), 'g')
    expect(el.textContent).not.toContain('Capacidad inusual')
    await type(byLabel(el, 'Unidad'), 'L')
    await type(byLabel(el, 'Capacidad *'), '3700')
    expect(el.textContent).toContain('Unidad poco común para PQS ABC: L')
    expect(el.textContent).toContain('Capacidad inusual: 3700 L (lo habitual es hasta 200 L)')
    await type(byLabel(el, 'Zona *'), 'Torre')
    await type(byLabel(el, 'Ubicación exacta *'), 'Hall')
    await type(byLabel(el, 'Intervalo hidrostático'), '5')
    await click(button(el, 'Guardar y generar QR'))
    expect(writeExtinguisher).toHaveBeenCalled()
    expect(el.textContent).not.toContain('Completa los campos obligatorios')
  })
})

describe('Informes: filtro por mes', () => {
  const report = (id, date) => ({ id, date, inspectorName: `Insp ${id}`, createdAt: { seconds: 1 } })
  const open = async (url) => {
    const el = await mount(<MemoryRouter initialEntries={[url]}><Reports /></MemoryRouter>)
    await emit('reports', list([report('a', '2026-12-03'), report('b', '2025-11-30'), report('c', '2026-10-01')]))
    return el
  }
  const select = (el) => el.querySelector('select[aria-label="Mes"]')

  it('lista los meses con informes, del más reciente al más antiguo, y filtra', async () => {
    const el = await open('/reports')
    expect([...select(el).options].map(o => o.textContent)).toEqual(['Todos los meses', 'Diciembre 2026', 'Octubre 2026', 'Noviembre 2025'])
    await type(select(el), '2025-11')
    expect(el.textContent).toContain('Insp b') // el año anterior se abre solo
    expect(el.textContent).not.toContain('Insp a')
    await type(select(el), '')
    expect(el.textContent).toContain('Insp a')
  })
  it('?mes= abre con ese mes, aunque no tenga informes', async () => {
    const el = await open('/reports?mes=2026-10')
    expect(select(el).value).toBe('2026-10')
    expect(el.textContent).toContain('Insp c')
    expect(el.textContent).not.toContain('Insp a')
    cleanup()
    expect((await open('/reports?mes=2026-09')).textContent).toContain('Sin informes en Septiembre 2026')
  })
})
