// @vitest-environment jsdom
// Inspección sin conexión: cada lectura falla por separado y un informe en cola no se ofrece de nuevo.
import 'fake-indexeddb/auto'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, button, click } from '../test/dom'
import { saveInspection, loadInspection, clearInspection, clearInspectionIf } from '../lib/inspectionStore'
import { loadPending } from '../lib/pendingInspection'
import { NO_INVENTORY } from '../lib/offlineCache'

let inventory, fromCache, report
const offline = () => Promise.reject(new Error('Failed to get document because the client is offline.'))
const snap = () => ({ docs: inventory.map(d => ({ id: d.id, data: () => d })), metadata: { fromCache } })
const auth = { user: { uid: 'u' }, profile: { name: 'Ana', role: 'inspector' }, orgId: 'EYP', org: {}, orgName: 'El Alcaraván', sites: [] }

vi.mock('firebase/firestore', () => ({
  doc: (_col, id) => id, setDoc: vi.fn(), deleteDoc: vi.fn(), serverTimestamp: vi.fn(),
  getDocs: vi.fn(async () => snap()),
  getDoc: vi.fn(async (ref) => ref === 'rep-1' && report ? report : offline()),
}))
vi.mock('../firebase', () => ({ db: {}, storage: {}, auth: {} }))
vi.mock('../lib/paths', () => ({ extinguishersCol: () => 'ext', reportsCol: () => 'rep', draftDoc: () => 'draft', orgDoc: () => 'org', extinguisherDoc: vi.fn(), inspectionPhotoPath: vi.fn() }))
vi.mock('../lib/signerList', () => ({ loadSigners: async () => [] }))
vi.mock('../lib/templates', () => ({ formatSource: async () => ({}), pdfBranding: async () => ({}) }))
vi.mock('html5-qrcode', () => ({ Html5Qrcode: class {} }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { default: InspectSession } = await import('./InspectSession')
const open = async () => {
  const el = await mount(<MemoryRouter><InspectSession /></MemoryRouter>)
  await act(async () => { await new Promise(r => setTimeout(r, 20)) })
  return el
}
const copy = { inspected: [{ extinguisherId: 'a' }], reportId: 'rep-1' }
const queued = (pending) => ({ exists: () => true, metadata: { hasPendingWrites: pending } })

beforeEach(async () => { inventory = [{ id: 'a', serial: 'A-1' }]; fromCache = true; report = null; await clearInspection('EYP', 'u') })
afterEach(cleanup)

describe('inspección sin conexión', () => {
  it('sin borrador en caché, los extintores salen de la caché', async () => {
    const el = await open()
    expect(el.textContent).toContain('1A inspeccionar')
    expect(button(el, 'Iniciar nueva inspección')).toBeDefined()
  })
  it('sin caché: mensaje claro, sin contadores ni botón de iniciar', async () => {
    inventory = []
    const el = await open()
    expect(el.textContent).toContain(NO_INVENTORY)
    expect(el.textContent).not.toContain('A inspeccionar')
    expect(button(el, 'Iniciar nueva inspección')).toBeUndefined()
  })
  it('sin la copia local no hay nada que retomar; con ella, se ofrece', async () => {
    await saveInspection('EYP', 'u', { inspected: copy.inspected })
    const el = await open()
    expect(button(document.body, 'Retomar inspección')).toBeDefined()
    await click(button(document.body, 'Retomar inspección'))
    expect(el.textContent).toContain('Iniciar nueva inspección')
  })
  it('informe en cola: no se vuelve a ofrecer (no se duplica) y la copia se conserva', async () => {
    await saveInspection('EYP', 'u', copy); report = queued(true)
    await open()
    expect(button(document.body, 'Retomar inspección')).toBeUndefined()
    expect(await loadInspection('EYP', 'u')).toBeDefined()
  })
  it('informe confirmado: la copia se borra', async () => {
    await saveInspection('EYP', 'u', copy); report = queued(false)
    expect(await loadPending('EYP', 'u')).toBeNull()
    expect(await loadInspection('EYP', 'u')).toBeUndefined()
  })
  it('informe rechazado (ya no está en la caché): la inspección se recupera', async () => {
    await saveInspection('EYP', 'u', copy)
    expect((await loadPending('EYP', 'u')).inspected).toHaveLength(1)
  })
  it('una confirmación tardía no borra una inspección posterior', async () => {
    await saveInspection('EYP', 'u', { inspected: copy.inspected })
    await clearInspectionIf('EYP', 'u', s => s.reportId === 'rep-1')
    expect(await loadInspection('EYP', 'u')).toBeDefined()
  })
})
