// @vitest-environment jsdom
// Ajustes finales de Grafito: manguera, textos, historial, NIT y notificación.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, button, click } from '../test/dom'
import { ROLE_CFG } from '../utils/roles'

const ext = { id: 'e1', serial: 'Y-1', zone: 'Torre', type: 'CO2', capacity: '5', capacityUnit: 'kg', expiryDate: '2020-01-01' }
const checks = { pressure: true, pasador: true, seal: true, paint: true, handle: true, hose: true, nozzle: true, cylinder: true, signage: false }
const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })) })
let docs = []
const auth = { user: { uid: 'u' }, profile: { name: 'Ana', role: 'admin' }, orgId: 'EYP', orgName: 'Org', sites: [], readOnly: false }

vi.mock('firebase/firestore', () => ({
  onSnapshot: (ref, _o, next) => { import('firebase/firestore').then(f => (ref === 'ficha' ? f.getDoc(ref) : f.getDocs(ref))).then(next); return () => {} },
  doc: vi.fn(), setDoc: vi.fn(), deleteDoc: vi.fn(), updateDoc: vi.fn(), addDoc: vi.fn(), serverTimestamp: vi.fn(),
  query: vi.fn(), orderBy: vi.fn(), limit: vi.fn(), where: vi.fn(), collection: vi.fn(), writeBatch: vi.fn(), deleteField: vi.fn(),
  getDocs: vi.fn(async () => snap(docs)),
  getDoc: vi.fn(async () => ({ id: ext.id, exists: () => true, data: () => ext })),
}))
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytes: vi.fn(), getDownloadURL: vi.fn(), deleteObject: vi.fn() }))
vi.mock('../firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn(), extinguisherDoc: () => 'ficha', reportsCol: vi.fn(), draftDoc: vi.fn(), orgsCol: vi.fn(), inspectionPhotoPath: vi.fn() }))
vi.mock('../lib/inspectionStore', () => ({
  loadInspection: async () => ({ inspected: [{ extinguisherId: 'e1', serial: 'Y-1', capacity: '5 kg', checks, result: 'novedad' }] }),
  saveInspection: async () => {}, clearInspection: async () => {},
}))
vi.mock('html5-qrcode', () => ({ Html5Qrcode: class { start() { return Promise.resolve() } stop() { return Promise.resolve() } } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false, sites: [], setSiteId: () => {} }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))

const page = async (path) => (await import(path)).default
const at = (url, route, Page) => mount(<MemoryRouter initialEntries={[url]}><Routes><Route path={route} element={<Page />} /></Routes></MemoryRouter>)

afterEach(() => { cleanup(); docs = []; vi.unstubAllGlobals() })

describe('Inspección', () => {
  it('"Finalizar inspección" con tilde y el ítem 6 sin ilustración de manguera', async () => {
    docs = [ext]
    const el = await at('/inspect', '/inspect', await page('./InspectSession'))
    await click(button(el, 'Retomar inspección'))
    await click(button(el, 'Iniciar nueva inspección'))
    expect(el.textContent).toContain('Finalizar inspección')
    await click(button(el, 'Corregir último'))
    const items = [...el.querySelectorAll('ol.list-none.border-t > li')]
    const hose = items[5]
    expect(hose.textContent).toContain('Manguera sin daños u obstr.')
    expect(hose.querySelector('svg[viewBox="0 0 300 114"], svg[role="img"]')).toBeNull()
    expect(hose.children).toHaveLength(2) // título y botones: sin caja vacía
    expect(items[0].querySelector('svg[role="img"]')).not.toBeNull() // el manómetro sigue
  })
})

describe('Textos', () => {
  it('el rol se muestra como Superadmin', () => expect(ROLE_CFG.superadmin.label).toBe('Superadmin'))

  it('el historial muestra los nombres del checklist en español', async () => {
    docs = [{ id: 'r1', date: '2026-01-01', items: [{ extinguisherId: 'e1', result: 'novedad', checks }] }]
    const el = await at('/extinguishers/e1', '/extinguishers/:id', await page('./ExtinguisherDetail'))
    await click(button(el, 'Historial'))
    await act(async () => {})
    for (const n of ['Presión', 'Precinto', 'Manguera', 'Boquilla', 'Señalización']) expect(el.textContent).toContain(n)
    for (const n of ['Seal', 'Hose', 'Nozz', 'Cyli']) expect(el.textContent).not.toContain(n)
  })

  it('sin NIT no hay línea de NIT', async () => {
    auth.profile.role = 'superadmin'
    docs = [{ id: 'a', name: 'Sin', sector: 'Empresa' }, { id: 'b', name: 'Con', nit: '900', sector: 'Empresa' }]
    const el = await at('/organizations', '/organizations', await page('./Organizations'))
    expect(el.textContent).not.toContain('undefined')
    expect(el.textContent.match(/NIT /g)).toHaveLength(1)
    auth.profile.role = 'admin'
  })

  it('la notificación del navegador dice "extintor vencido"', async () => {
    const Notification = vi.fn()
    Notification.permission = 'granted'
    vi.stubGlobal('Notification', Notification)
    docs = [ext]
    await at('/', '/', await page('./Dashboard'))
    await act(async () => {})
    expect(Notification.mock.calls[0][1].body).toBe('1 extintor vencido en Org')
  })
})
