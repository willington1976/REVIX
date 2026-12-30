// @vitest-environment jsdom
// Los formularios guardan los valores normalizados; búsqueda y duplicados ignoran mayúsculas, tildes y espacios.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, click, type, button } from '../test/dom'

const stored = { id: 'e1', serial: 'Y-01', placa: 'PL-7', zone: 'Área pública', type: 'CO2', capacity: '5', capacityUnit: 'kg', exactLocation: 'Hall' }
const people = [{ id: 'a', name: 'Ángela Peña', email: 'angela@x.co', role: 'inspector', orgId: 'EYP' }, { id: 'b', name: 'Beto', email: 'beto@x.co', role: 'inspector', orgId: 'EYP' }]
const checks = { pressure: true, pasador: true, seal: true, paint: true, handle: true, hose: true, nozzle: true, cylinder: true, signage: false }
let auth, local, data
const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })), size: list.length, empty: !list.length })
vi.mock('firebase/firestore', () => ({
  onSnapshot: (ref, _o, next) => { import('firebase/firestore').then(f => (ref === 'ext' ? f.getDoc(ref) : f.getDocs(ref))).then(next); return () => {} },
  getDocs: vi.fn(async (col) => snap(data[col] || [])),
  getDoc: vi.fn(async () => ({ id: 'e1', exists: () => true, data: () => stored })),
  updateDoc: vi.fn(), deleteDoc: vi.fn(), setDoc: vi.fn(), addDoc: vi.fn(), serverTimestamp: vi.fn(() => 'ahora'),
  writeBatch: vi.fn(() => batch), doc: vi.fn(() => ({ id: 'nuevo' })), query: vi.fn((c) => c), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn(), getCountFromServer: vi.fn(),
}))
const batch = { set: vi.fn(), update: vi.fn(), commit: vi.fn() }
vi.mock('firebase/storage', () => ({ uploadBytes: vi.fn(), getDownloadURL: vi.fn() }))
vi.mock('../firebase', () => ({ db: {} }))
vi.mock('../lib/paths', () => ({
  usersCol: () => 'users', orgsCol: () => 'orgs', sitesCol: () => 'sites', extinguishersCol: () => 'extinguishers', reportsCol: () => 'reports',
  userDoc: (id) => id, orgDoc: (id) => id, siteDoc: (o, id) => id, extinguisherDoc: () => 'ext', draftDoc: () => 'draft',
  brandingLogoRef: () => 'logo', extinguisherPhotoPath: () => 'p', inspectionPhotoPath: () => 'p',
}))
vi.mock('../lib/extinguisherWrite', () => ({ writeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/templates', () => ({ listTemplates: async () => [], formatSource: async () => ({}), trackTemplateUse: vi.fn(), templateFromOrg: vi.fn() }))
vi.mock('../lib/offlineWrite', () => ({ commit: vi.fn(async () => 'synced') }))
vi.mock('../lib/userAdmin', () => ({ setOrgUserDisabled: vi.fn(), deleteOrgUser: vi.fn(), normalizeOrgData: vi.fn() }))
vi.mock('../lib/signerList', () => ({ loadSigners: async () => [] }))
vi.mock('../lib/photoQueue', () => ({ compressImage: vi.fn(), enqueuePhoto: vi.fn() }))
vi.mock('../lib/photoSync', () => ({ syncPhotos: vi.fn(async () => {}) }))
vi.mock('../lib/inspectionStore', () => ({ loadInspection: async () => local, saveInspection: vi.fn(async () => {}), clearInspection: vi.fn(async () => {}) }))
vi.mock('../utils/branding', () => ({ loadOrgBranding: async () => ({}) }))
vi.mock('html5-qrcode', () => ({ Html5Qrcode: class { start() { return Promise.resolve() } stop() { return Promise.resolve() } } }))
vi.mock('qrcode.react', () => ({ QRCodeCanvas: () => null }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false, sites: [], siteId: '', setSiteId: () => {} }) }))
vi.mock('../components/AppShell', () => ({ TopBar: ({ right }) => right ?? null, AppFooter: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))

const { setDoc, addDoc, updateDoc } = await import('firebase/firestore')
const { writeExtinguisher } = await import('../lib/extinguisherWrite')
const { saveInspection } = await import('../lib/inspectionStore')
const { normalizeOrgData } = await import('../lib/userAdmin')
const { default: ExtinguisherForm } = await import('./ExtinguisherForm')
const { default: ExtinguisherList } = await import('./ExtinguisherList')
const { default: ExtinguisherDetail } = await import('./ExtinguisherDetail')
const { default: UserManagement } = await import('./UserManagement')
const { default: Organizations } = await import('./Organizations')
const { default: InspectSession } = await import('./InspectSession')
const { default: SitesManager } = await import('../components/SitesManager')
const { default: OrgEditor } = await import('../components/OrgEditor')
const { default: NormalizeData } = await import('../components/NormalizeData')

beforeEach(() => {
  vi.clearAllMocks()
  local = null
  data = { extinguishers: [stored], users: people, sites: [{ id: 'n', name: 'Norte', active: true, zones: ['Área pública'] }], orgs: [] }
  auth = { user: { uid: 'me' }, profile: { role: 'admin', name: 'Admin' }, orgId: 'EYP', org: {}, orgName: 'Aeropuerto', sites: [] }
})
afterEach(cleanup)

const page = (node, path = '/') => mount(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>)
const byPlaceholder = (el, p) => el.querySelector(`[placeholder="${p}"]`)
const byLabel = (el, text) => [...el.querySelectorAll('label')].find(l => l.textContent === text).parentElement.querySelector('input, select, textarea')

describe('registrar extintor', () => {
  async function fill(serial) {
    const el = await page(<ExtinguisherForm />)
    await type(byPlaceholder(el, 'EXT-001'), serial)
    await type(byPlaceholder(el, 'PLACA-001'), ' pl-9 ')
    await type(byLabel(el, 'Tipo *'), 'co2')
    await type(byLabel(el, 'Capacidad *'), '5')
    await type(byLabel(el, 'Zona *'), '  torre   de control ')
    await type(byLabel(el, 'Ubicación exacta *'), 'junto a la cámara CCTV ')
    await click(button(el, 'Guardar y generar QR'))
    return el
  }
  it('guarda normalizado y con teclado según el dato', async () => {
    const el = await page(<ExtinguisherForm />)
    expect(byPlaceholder(el, 'EXT-001').getAttribute('autocapitalize')).toBe('characters')
    expect(byPlaceholder(el, 'EXT-001').getAttribute('spellcheck')).toBe('false')
    cleanup()
    await fill(' y-02 ')
    expect(writeExtinguisher.mock.calls[0][3]).toMatchObject({ serial: 'Y-02', placa: 'PL-9', zone: 'Torre de control', exactLocation: 'Junto a la cámara CCTV' })
  })
  it('"y 01" es el mismo serial que "Y-01"', async () => {
    const el = await fill('y 01')
    expect(el.textContent).toContain('Ya existe un extintor con serial "Y-01"')
    expect(writeExtinguisher).not.toHaveBeenCalled()
  })
})

describe('editar extintor', () => {
  const open = async () => {
    const el = await page(<Routes><Route path="/e/:id" element={<ExtinguisherDetail />} /></Routes>, '/e/e1')
    await click(button(el, 'Editar datos'))
    return el
  }
  it('no deja poner el serial de otro', async () => {
    data.extinguishers = [stored, { ...stored, id: 'e2', serial: 'Y-02' }]
    const el = await open()
    await type(byLabel(el, 'Serial / Código'), ' y 02 ')
    await click(button(el, 'Guardar cambios'))
    expect(writeExtinguisher).not.toHaveBeenCalled()
    expect(el.textContent).toContain('Ya existe un extintor con serial "Y-02"')
  })
  it('guarda normalizado', async () => {
    const el = await open()
    await type(byLabel(el, 'Ubicación exacta'), ' puerta  3 del SEI')
    await click(button(el, 'Guardar cambios'))
    expect(writeExtinguisher.mock.calls[0][3]).toMatchObject({ serial: 'Y-01', exactLocation: 'Puerta 3 del SEI' })
  })
})

describe('editar extintor: ubicación exacta obligatoria', () => {
  it('vacía no se guarda', async () => {
    const el = await page(<Routes><Route path="/e/:id" element={<ExtinguisherDetail />} /></Routes>, '/e/e1')
    await click(button(el, 'Editar datos'))
    await type(byLabel(el, 'Ubicación exacta'), '   ')
    await click(button(el, 'Guardar cambios'))
    expect(writeExtinguisher).not.toHaveBeenCalled()
    expect(el.textContent).toContain('Indica la ubicación exacta')
  })
})

describe('búsqueda', () => {
  it.each(['y01', 'Y 01', 'area PUBLICA', 'pl7'])('inventario: "%s" encuentra el extintor', async (q) => {
    const el = await page(<ExtinguisherList />)
    await type(byPlaceholder(el, 'Buscar serial, zona, tipo...'), q)
    expect(el.textContent).not.toContain('Sin resultados')
  })
  it('usuarios: sin tildes ni mayúsculas', async () => {
    const el = await page(<UserManagement />)
    await type(byPlaceholder(el, 'Buscar nombre o correo...'), 'angelapena')
    expect(el.textContent).toContain('Ángela Peña')
    expect(el.textContent).not.toContain('beto@x.co')
  })
})

describe('organizaciones y sedes', () => {
  it('crear organización', async () => {
    const el = await page(<Organizations />)
    await click(el.querySelector('[aria-label="Nueva organización"]'))
    await type(byLabel(el, 'Nombre *'), '  aeropuerto   El Alcaraván ')
    await type(byLabel(el, 'NIT *'), ' 900.123.456 - 7 ')
    await type(byLabel(el, 'Nombre de la sede *'), 'sede  principal')
    await type(byLabel(el, 'Dirección'), ' km 3 vía SEI ')
    await click(button(el, 'Crear organización'))
    expect(batch.set.mock.calls[0][1]).toMatchObject({ name: 'Aeropuerto El Alcaraván', nit: '900.123.456-7' })
    expect(batch.set.mock.calls[1][1]).toMatchObject({ name: 'Sede principal', address: 'Km 3 vía SEI' })
  })
  it('editar organización', async () => {
    const el = await page(<OrgEditor org={{ id: 'EYP', name: 'Aeropuerto', nit: '1' }} />)
    await type(byLabel(el, 'Líder de Estación'), 'ana  DE LA cruz')
    await type(byLabel(el, 'NIT *'), ' 900 -k')
    await click(button(el, 'Guardar organización'))
    expect(updateDoc.mock.calls[0][1]).toMatchObject({ stationLeader: 'Ana de la Cruz', nit: '900-K' })
    expect(byLabel(el, 'Líder de Estación').value).toBe('Ana de la Cruz')
  })
  it('sedes y zonas: guarda normalizado y "area publica" ya existe', async () => {
    const el = await page(<SitesManager orgId="EYP" />)
    await type(el.querySelector('[aria-label="Nueva sede"]'), ' sede  sur ')
    await click(el.querySelector('[aria-label="Agregar sede"]'))
    expect(addDoc.mock.calls[0][1]).toMatchObject({ name: 'Sede sur' })
    await click(button(el, 'Norte'))
    await type(el.querySelector('[aria-label="Nueva zona"]'), 'area  publica')
    await click(el.querySelector('[aria-label="Agregar zona"]'))
    expect(el.textContent).toContain('Esa zona ya existe')
    await type(el.querySelector('[aria-label="Nueva zona"]'), ' grupo SEI')
    await click(el.querySelector('[aria-label="Agregar zona"]'))
    await click(button(el, 'Guardar sede'))
    expect(updateDoc.mock.calls[0][1].zones).toEqual(['Área pública', 'Grupo SEI'])
  })
})

describe('inspección', () => {
  it('la novedad se guarda con mayúscula inicial y las siglas intactas', async () => {
    local = { inspected: [{ extinguisherId: 'e1', serial: 'Y-01', capacity: '5 kg', checks, result: 'novedad', novedad: 'x' }] }
    const el = await page(<InspectSession />)
    await click(button(el, 'Retomar inspección'))
    await click(button(el, 'Iniciar nueva inspección'))
    await click(button(el, 'Corregir último'))
    await type(el.querySelector('textarea'), '  falta señalización   CCTV ')
    await click(button(el, 'Guardar y escanear siguiente'))
    expect(saveInspection.mock.lastCall[2].inspected[0].novedad).toBe('Falta señalización CCTV')
  })
})

describe('Normalizar datos', () => {
  it('simula primero y solo aplica al escribir NORMALIZAR', async () => {
    normalizeOrgData.mockResolvedValue({ changes: [{ orgName: 'Aeropuerto', collection: 'extinguishers', label: 'y-01', field: 'serial', from: 'y-01', to: 'Y-01' }], conflicts: [] })
    const el = await page(<NormalizeData />)
    expect(normalizeOrgData.mock.calls).toEqual([[{ apply: false }]])
    expect(el.textContent).toContain('“y-01” → “Y-01”')
    await click(button(el, 'Aplicar cambios'))
    const confirm = () => button(el.querySelector('[role="dialog"]'), 'Normalizar')
    expect(confirm().disabled).toBe(true)
    await type(el.querySelector('[role="dialog"] input'), 'NORMALIZAR')
    await click(confirm())
    expect(normalizeOrgData).toHaveBeenCalledWith({ apply: true })
  })
})
