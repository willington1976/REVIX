// @vitest-environment jsdom
// Ninguna acción destructiva se ejecuta sin confirmar; las reforzadas exigen el texto exacto.
// (Eliminar sede está en components/SitesManager.test.jsx.)
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, click, type, button } from '../test/dom'

const checks = { pressure: true, pasador: true, seal: true, paint: true, handle: true, hose: true, nozzle: true, cylinder: true, signage: false }
const item = (id, over = {}) => ({ extinguisherId: id, serial: `S-${id}`, capacity: '5 kg', checks, result: 'novedad', novedad: 'x', ...over })
const ext = { id: 'e1', serial: 'S-e1', placa: 'Y-1', zone: 'Torre', type: 'CO2', capacity: '5', capacityUnit: 'kg', photoContext: 'https://x/a.jpg' }
const users = [{ id: 'b', name: 'Beto', role: 'inspector', orgId: 'EYP', active: true }]
const orgs = [{ id: 'EYP', name: 'Aeropuerto' }, { id: 'OTRA', name: 'Colegio' }]
const sites = [{ id: 'n', name: 'Norte', active: true, zones: ['Hangar'] }, { id: 's', name: 'Sur', active: true, zones: [] }]
let auth, local, draft, docs

const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })), size: list.length, empty: !list.length })
vi.mock('firebase/firestore', () => ({
  getDocs: vi.fn(async (col) => snap({ users, orgs, sites, extinguishers: [ext, { ...ext, id: 'e2', serial: 'S-e2' }] }[col] || [])),
  getDoc: vi.fn(async (ref) => docs[ref] ? { exists: () => true, data: () => docs[ref] } : ref === 'draft'
    ? { exists: () => !!draft, data: () => ({ inspected: draft }) }
    : { id: 'e1', exists: () => true, data: () => ext }),
  onSnapshot: (ref, _o, next) => { import('firebase/firestore').then(f => f.getDoc(ref)).then(next); return () => {} },
  updateDoc: vi.fn(), deleteDoc: vi.fn(), setDoc: vi.fn(), addDoc: vi.fn(), serverTimestamp: vi.fn(),
  doc: vi.fn(() => ({ id: 'r1' })), query: vi.fn((c) => c), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn(), getCountFromServer: vi.fn(), collection: vi.fn(),
}))
vi.mock('firebase/storage', () => ({ uploadBytes: vi.fn(), getDownloadURL: vi.fn(async () => 'u'), deleteObject: vi.fn() }))
vi.mock('../firebase', () => ({ db: {} }))
vi.mock('firebase/auth', () => ({ updatePassword: vi.fn(), reauthenticateWithCredential: vi.fn(), EmailAuthProvider: {} }))
vi.mock('../lib/paths', () => ({
  usersCol: () => 'users', orgsCol: () => 'orgs', sitesCol: () => 'sites', extinguishersCol: () => 'extinguishers', reportsCol: () => 'reports',
  userDoc: (id) => id, orgDoc: (id) => id, siteDoc: (o, id) => id, extinguisherDoc: () => 'ext', purgedDoc: () => 'purged', draftDoc: () => 'draft',
  brandingLogoRef: () => 'logo', templateDoc: (id) => id || { id: 't' }, extinguisherPhotoPath: () => 'p', inspectionPhotoPath: () => 'p',
}))
vi.mock('../lib/extinguisherWrite', () => ({ writeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/purgeExtinguisher', () => ({ purgeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/signerList', () => ({ loadSigners: async () => [{ uid: 'u', name: 'Ana' }, { uid: 'b', name: 'Beto Díaz' }] }))
vi.mock('../lib/offlineWrite', () => ({ commit: vi.fn(async () => 'synced') }))
vi.mock('../lib/userAdmin', () => ({ setOrgUserDisabled: vi.fn(), deleteOrgUser: vi.fn() }))
vi.mock('../lib/photoQueue', () => ({ compressImage: vi.fn(async () => new Blob(['x'])), enqueuePhoto: vi.fn() }))
vi.mock('../lib/photoSync', () => ({ syncPhotos: vi.fn(async () => {}) }))
vi.mock('../lib/inspectionStore', () => ({ loadInspection: async () => local, saveInspection: vi.fn(async () => {}), clearInspection: vi.fn(async () => {}) }))
vi.mock('../utils/generatePDF', () => ({ generateInspectionPDF: () => ({ output: () => new Blob(), save: () => {} }) }))
vi.mock('../utils/branding', () => ({ loadOrgBranding: async () => ({}) }))
vi.mock('html5-qrcode', () => ({ Html5Qrcode: class { start() { return Promise.resolve() } stop() { return Promise.resolve() } } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false, sites: [], setSiteId: () => {} }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))

const { updateDoc, deleteDoc, setDoc } = await import('firebase/firestore')
const { writeExtinguisher } = await import('../lib/extinguisherWrite')
const { purgeExtinguisher } = await import('../lib/purgeExtinguisher')
const { uploadBytes } = await import('firebase/storage')
const { commit } = await import('../lib/offlineWrite')
const { setOrgUserDisabled, deleteOrgUser } = await import('../lib/userAdmin')
const { enqueuePhoto } = await import('../lib/photoQueue')
const { clearInspection, saveInspection } = await import('../lib/inspectionStore')
const { default: UserManagement } = await import('./UserManagement')
const { default: ExtinguisherDetail } = await import('./ExtinguisherDetail')
const { default: InspectSession } = await import('./InspectSession')
const { default: MyAccount } = await import('./MyAccount')
const { default: SitesManager } = await import('../components/SitesManager')
const { default: OrgEditor } = await import('../components/OrgEditor')

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = () => 'blob:x'
  auth = { user: { uid: 'u' }, profile: { name: 'Ana', role: 'superadmin' }, orgId: 'EYP', orgName: 'Aeropuerto', sites: [], readOnly: false, logout: vi.fn() }
  local = null; draft = null; docs = {}
})
afterEach(cleanup)

const dialog = (el) => [...el.querySelectorAll('[role="dialog"]')].at(-1)
const at = (url, route, Page) => mount(<MemoryRouter initialEntries={[url]}><Routes><Route path={route} element={<Page />} /></Routes></MemoryRouter>)
const pick = (input) => act(async () => {
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'f.png', { type: 'image/png' })], configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
})

// Abre la hoja, comprueba que abrirla, tocar fuera y "Cancelar" no ejecutan nada, y luego confirma.
async function confirms(el, { open, title, label, word, spy }) {
  await open()
  expect(dialog(el).textContent).toContain(title)
  await click(dialog(el).parentElement)
  expect(dialog(el).textContent).toContain(title)
  await click(button(dialog(el), 'Cancelar'))
  expect(spy).not.toHaveBeenCalled()
  await open()
  const go = () => [...dialog(el).querySelectorAll('button')].find(b => b.textContent === label)
  if (word) {
    expect(go().disabled).toBe(true)
    await type(dialog(el).querySelector('input'), `${word}x`)
    expect(go().disabled).toBe(true)
    await type(dialog(el).querySelector('input'), word)
  }
  expect(spy).not.toHaveBeenCalled()
  await click(go())
  expect(spy).toHaveBeenCalled()
}

describe('Usuarios', () => {
  const menu = async (el) => { if (!button(el, 'Eliminar usuario')) await click(el.querySelector('button[aria-label="Acciones de Beto"]')) }

  it('eliminar (reforzada)', async () => {
    const el = await mount(<UserManagement />)
    await confirms(el, { title: '¿Eliminar a Beto?', label: 'Eliminar', word: 'ELIMINAR', spy: deleteOrgUser,
      open: async () => { await menu(el); await click(button(el, 'Eliminar usuario')) } })
  })
  it('desactivar', async () => {
    const el = await mount(<UserManagement />)
    await confirms(el, { title: '¿Desactivar a Beto?', label: 'Desactivar', spy: setOrgUserDisabled,
      open: async () => { await menu(el); await click(button(el, 'Desactivar usuario')) } })
  })
  it('cambiar rol', async () => {
    const el = await mount(<UserManagement />)
    await confirms(el, { title: '¿Cambiar el rol de Beto?', label: 'Cambiar rol', spy: updateDoc,
      open: async () => { await menu(el); await click(button(dialog(el), 'Admin')) } })
    expect(updateDoc).toHaveBeenCalledWith('b', { role: 'admin' })
  })
  it('trasladar', async () => {
    const el = await mount(<UserManagement />)
    await confirms(el, { title: '¿Trasladar a Beto?', label: 'Trasladar', spy: updateDoc,
      open: async () => { await menu(el); await type(el.querySelector('select'), 'OTRA') } })
    expect(updateDoc).toHaveBeenCalledWith('b', { orgId: 'OTRA' })
  })
})

describe('Extintor', () => {
  beforeEach(() => { auth.profile.role = 'admin' })
  const page = () => at('/extinguishers/e1', '/extinguishers/:id', ExtinguisherDetail)
  it('eliminar (recuperable, con motivo opcional)', async () => {
    const el = await page()
    await confirms(el, { title: '¿Eliminar el extintor Y-1?', label: 'Eliminar', spy: writeExtinguisher,
      open: () => click(button(el, 'Eliminar extintor')) })
    expect(writeExtinguisher.mock.calls[0].slice(1, 4)).toEqual(['delete', expect.objectContaining({ id: 'e1' }), { deleted: true }])
    expect(deleteDoc).not.toHaveBeenCalled()
  })
  it('eliminar definitivamente (reforzada: la placa)', async () => {
    const el = await page()
    await confirms(el, { title: '¿Eliminar definitivamente el extintor Y-1?', label: 'Eliminar', word: 'Y-1', spy: purgeExtinguisher,
      open: () => click(button(el, 'Eliminar definitivamente')) })
    // Se archiva lo guardado tal cual, sin el id que añade la pantalla.
    expect(purgeExtinguisher.mock.calls[0][2]).toEqual(ext)
    expect(deleteDoc).not.toHaveBeenCalled()
  })
  it('el inspector no tiene "Eliminar definitivamente"', async () => {
    auth.profile.role = 'inspector'
    const el = await page()
    expect(button(el, 'Eliminar extintor')).toBeTruthy()
    expect(button(el, 'Eliminar definitivamente')).toBeUndefined()
  })
  it('reemplazar una foto', async () => {
    const el = await page()
    await click(button(el, 'Fotos'))
    await confirms(el, { title: '¿Reemplazar la foto de entorno Y-1?', label: 'Reemplazar', spy: enqueuePhoto,
      open: () => pick(el.querySelector('input[type="file"]')) })
  })
})

describe('Sede y zonas', () => {
  const card = async () => { const el = await mount(<SitesManager orgId="EYP" />); await click(button(el, 'Norte')); return el }
  it('desactivar sede', async () => {
    const el = await card()
    await confirms(el, { title: '¿Desactivar la sede Norte?', label: 'Desactivar', spy: updateDoc,
      open: () => click(button(el, 'Desactivar sede')) })
  })
  it('quitar zona', async () => {
    const el = await card()
    const zone = () => el.querySelector('input[aria-label="Zona 1"]')
    const open = () => click(el.querySelector('button[aria-label="Eliminar zona"]'))
    await open(); await click(button(dialog(el), 'Cancelar'))
    expect(zone().value).toBe('Hangar')
    await open(); await click(button(dialog(el), 'Quitar zona'))
    expect(zone()).toBeNull()
  })
  it('vaciar el texto de una zona no la quita al guardar', async () => {
    const el = await card()
    await type(el.querySelector('input[aria-label="Zona 1"]'), '')
    await click(button(el, 'Guardar sede'))
    expect(updateDoc).not.toHaveBeenCalled()
    expect(el.textContent).toContain('Hay una zona sin nombre')
  })
})

describe('Organización', () => {
  const org = { id: 'EYP', name: 'Aeropuerto', nit: '900', logoUrl: 'https://x/logo.png' }
  it('desactivar', async () => {
    const el = await mount(<OrgEditor org={org} canEditStatus />)
    await type([...el.querySelectorAll('select')].find(s => s.textContent.includes('Inactiva')), '0')
    await confirms(el, { title: '¿Desactivar Aeropuerto?', label: 'Desactivar', spy: updateDoc,
      open: () => click(button(el, 'Guardar organización')) })
  })
  it('admin con plantilla: nombre, NIT y OACI en solo lectura y no se envían', async () => {
    const el = await mount(<OrgEditor org={{ ...org, templateId: 't', icaoCode: 'SKYP' }} />)
    const locked = [...el.querySelectorAll('input[readonly]')].map(i => i.value)
    expect(locked).toEqual(expect.arrayContaining(['Aeropuerto', '900', 'SKYP']))
    await click(button(el, 'Guardar organización'))
    const sent = updateDoc.mock.calls[0][1]
    expect(sent).not.toHaveProperty('nit')
    expect(sent).not.toHaveProperty('name')
  })
  it('reemplazar el logo', async () => {
    const el = await mount(<OrgEditor org={org} />)
    await confirms(el, { title: '¿Reemplazar el logo de Aeropuerto?', label: 'Reemplazar', spy: uploadBytes,
      open: () => pick(el.querySelector('input[type="file"]')) })
  })
})

describe('Inspección', () => {
  const page = () => at('/inspect', '/inspect', InspectSession)
  const resume = async (el) => { await click(button(el, 'Retomar inspección')); await click(button(el, 'Iniciar nueva inspección')) }
  const withDraft = () => { local = { inspected: [item('e1')] }; draft = [item('e2')] }

  it('descartar la inspección del dispositivo (reforzada)', async () => {
    local = { inspected: [item('e1')] }
    const el = await page()
    await confirms(el, { title: '¿Descartar la inspección sin terminar?', label: 'Descartar', word: 'DESCARTAR', spy: clearInspection,
      open: () => click(button(dialog(el), 'Descartar')) })
  })
  it('descartar la sesión guardada (reforzada)', async () => {
    draft = [item('e2')]
    const el = await page()
    await confirms(el, { title: '¿Descartar la sesión guardada?', label: 'Descartar', word: 'DESCARTAR', spy: deleteDoc,
      open: async () => {
        if (!button(el, 'Descartar y empezar')) await click(button(el, 'Retomar sesión guardada'))
        await click(button(el, 'Descartar y empezar'))
      } })
  })
  it('pausar encima de otra sesión guardada (reforzada)', async () => {
    withDraft()
    const el = await page()
    await resume(el)
    await confirms(el, { title: '¿Reemplazar la sesión guardada?', label: 'Reemplazar', word: 'DESCARTAR', spy: setDoc,
      open: () => click(button(el, 'Pausar y guardar')) })
  })
  it('retomar la sesión guardada encima de lo revisado (reforzada)', async () => {
    withDraft()
    const el = await page()
    await click(button(el, 'Retomar inspección'))
    const open = async () => {
      if (!button(el, 'Descartar y empezar')) await click(button(el, 'Retomar sesión guardada'))
      await click([...el.querySelectorAll('button')].find(b => b.textContent.trim() === 'Retomar sesión'))
    }
    await open()
    await click(button(dialog(el), 'Cancelar'))
    await click(button(el, 'Iniciar nueva inspección'))
    expect(el.textContent).toContain('S-e1') // sigue lo que llevaba
  })
  it('finalizar no borra una sesión guardada que el informe no incluye', async () => {
    withDraft()
    const el = await page()
    await resume(el)
    await click(button(el, 'Finalizar (falta'))
    await click(button(el, 'Finalizar igual'))
    await confirms(el, { title: '¿Emitir el informe de 1 extintor revisado?', label: 'Emitir informe', spy: commit,
      open: () => click(button(el, 'Finalizar y generar PDF')) })
    expect(deleteDoc).not.toHaveBeenCalled()
  })
  it('corregir conserva la foto; quitarla y "Marcar todo como OK" sobre una Falla se confirman', async () => {
    local = { inspected: [item('e1', { photo: new Blob(['x']) })] }
    const el = await page()
    await resume(el)
    await click(button(el, 'Corregir último'))
    const falla = () => el.textContent.includes('requerida')
    await click(button(el, 'Marcar todo como OK'))
    await click(button(dialog(el), 'Cancelar'))
    expect(falla()).toBe(true)
    await click(button(el, 'Marcar todo como OK'))
    await click(button(dialog(el), 'Marcar OK'))
    expect(falla()).toBe(false)
    await click(button(el, 'Quitar foto'))
    await click(button(dialog(el), 'Cancelar'))
    expect(button(el, 'Quitar foto')).toBeTruthy()
    await click(button(el, 'Quitar foto'))
    await click(button(dialog(el), 'Quitar foto'))
    expect(button(el, 'Quitar foto')).toBeUndefined()
  })
})

describe('Cerrar sesión', () => {
  it('se confirma y la hoja no se cierra tocando fuera', async () => {
    const el = await mount(<MemoryRouter><MyAccount /></MemoryRouter>)
    await confirms(el, { title: '¿Cerrar sesión?', label: 'Salir', spy: auth.logout,
      open: () => click(button(el, 'Cerrar sesión')) })
  })
})

describe('Firmantes', () => {
  const sel = (el, label) => el.querySelector(`select[aria-label="${label}"]`)
  const open = async () => {
    const el = await at('/inspect', '/inspect', InspectSession)
    await click(button(el, 'Retomar inspección')); await click(button(el, 'Iniciar nueva inspección'))
    return el
  }
  const summary = async (el) => { await click(button(el, 'Finalizar (falta 1)')); await click(button(el, 'Finalizar igual')) }

  it('se eligen de la lista o se escriben, sin ofrecerse uno mismo, y se guardan', async () => {
    local = { inspected: [item('e1')] }
    const el = await open(); await summary(el)
    expect(sel(el, 'Segundo inspector').textContent).not.toContain('Ana')
    expect(sel(el, 'Oficial de Servicio').textContent).toContain('Ana')
    await type(sel(el, 'Segundo inspector'), 'Beto Díaz')
    await type(sel(el, 'Oficial de Servicio'), 'Otro')
    await type(el.querySelector('input[aria-label="Nombre: Oficial de Servicio"]'), 'carla núñez')
    expect(saveInspection.mock.calls.at(-1)[2]).toMatchObject({ second: { choice: 'Beto Díaz' }, officer: { choice: 'Otro', custom: 'carla núñez' } })
  })
  it('se conservan al retomar la inspección del dispositivo', async () => {
    local = { inspected: [item('e1')], second: { choice: 'Beto Díaz', custom: '' }, officer: { choice: 'Otro', custom: 'Carla' } }
    const el = await open(); await summary(el)
    expect(sel(el, 'Segundo inspector').value).toBe('Beto Díaz')
    expect(el.querySelector('input[aria-label="Nombre: Oficial de Servicio"]').value).toBe('Carla')
  })
  it('el informe guarda una copia de lo que se imprime', async () => {
    docs = { EYP: { name: 'El Alcaraván', templateId: 'tpl', icaoCode: 'SKYP', stationLeader: 'luis peña' }, tpl: { formCode: 'MSER', logoUrl: '' } }
    auth.org = docs.EYP
    local = { inspected: [item('e1')], second: { choice: 'Beto Díaz', custom: '' }, officer: { choice: 'Otro', custom: 'carla núñez' } }
    const el = await open(); await summary(el)
    await click(button(el, 'Finalizar y generar PDF')); await click(button(dialog(el), 'Emitir informe'))
    await vi.waitFor(() => expect(setDoc).toHaveBeenCalled())
    expect(setDoc.mock.calls[0][1].printed).toMatchObject({ formCode: 'MSER', orgName: 'El Alcaraván', icaoCode: 'SKYP',
      signers: { inspector: 'Ana', second: 'Beto Díaz', officer: 'Carla Núñez', leader: 'Luis Peña' } })
  })
})
