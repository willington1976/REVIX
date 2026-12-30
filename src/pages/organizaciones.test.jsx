// @vitest-environment jsdom
// Superadmin: salida del modo soporte, desactivar y eliminar organizaciones.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { mount, cleanup, click, type, button } from '../test/dom'

let auth, orgs
const setSupportOrgId = vi.fn()
const api = vi.hoisted(() => ({ deleteOrganization: vi.fn(), setOrganizationActive: vi.fn(async () => {}) }))
const snap = (list) => ({ docs: list.map(d => ({ id: d.id, data: () => d })) })
vi.mock('firebase/firestore', () => ({ getDocs: vi.fn(async () => snap(orgs)), query: vi.fn(), orderBy: vi.fn(), writeBatch: vi.fn(), serverTimestamp: vi.fn(), doc: vi.fn() }))
vi.mock('../firebase', () => ({ db: {} }))
vi.mock('../lib/paths', () => ({ orgsCol: vi.fn(), siteDoc: vi.fn() }))
vi.mock('../lib/templates', () => ({ listTemplates: async () => [], templateFromOrg: vi.fn(), trackTemplateUse: vi.fn() }))
vi.mock('../lib/userAdmin', () => api)
vi.mock('../components/SitesManager', () => ({ default: () => null }))
vi.mock('../components/OrgEditor', () => ({ default: () => null }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AppShell', () => ({ TopBar: ({ title }) => <h1>{title}</h1>, AppFooter: () => null }))

const { default: Organizations } = await import('./Organizations')
const { default: MyAccount } = await import('./MyAccount')
const { SideNav } = await import('../components/ui/SideNav')

const counts = { sites: 1, extinguishers: 4, deleted: 0, purged: 0, reports: 0, users: 2, imports: 0, drafts: 0, files: 3 }
const support = (supportOrgId) => {
  auth = { user: { uid: 'sa', email: 's@x.com' }, profile: { name: 'Sara', role: 'superadmin' }, isSuperAdmin: true,
    orgId: supportOrgId, orgName: 'El Yopal', org: null, readOnly: !!supportOrgId, supportOrgId, setSupportOrgId }
}
const app = (path, el) => mount(
  <MemoryRouter initialEntries={[path]}>{el}<Routes>
    <Route path="/organizations" element={<Organizations />} />
    <Route path="/account" element={<MyAccount />} />
    <Route path="*" element={null} />
  </Routes></MemoryRouter>)
const dialog = (el) => el.querySelector('[role="dialog"]')
const open = async () => {
  const el = await app('/organizations')
  await click(el.querySelector('button[aria-expanded]'))
  return el
}

beforeEach(() => {
  support(null); orgs = [{ id: 'a', name: 'Org A', sector: 'Empresa', active: true }]
  api.deleteOrganization.mockReset(); api.setOrganizationActive.mockClear(); setSupportOrgId.mockReset()
})
afterEach(cleanup)

describe('modo soporte: "Volver a Organizaciones"', () => {
  it('en el menú lateral sale del modo y muestra la lista', async () => {
    support('EYP')
    const el = await app('/reports-x', <SideNav />)
    const link = [...el.querySelectorAll('a')].find(a => a.textContent === 'Volver a Organizaciones')
    expect(setSupportOrgId).not.toHaveBeenCalled()
    await click(link)
    expect(setSupportOrgId).toHaveBeenCalledWith(null)
    expect(el.textContent).toContain('Org A')
  })
  it('en Cuenta (celular) también', async () => {
    support('EYP')
    const el = await app('/account')
    await click(button(el, 'Volver a Organizaciones'))
    expect(setSupportOrgId).toHaveBeenCalledWith(null)
    expect(el.textContent).toContain('Org A')
  })
  it('fuera del modo soporte dice "Organizaciones"', async () => {
    const el = await app('/x', <SideNav />)
    expect(el.textContent).toContain('Organizaciones')
    expect(el.textContent).not.toContain('Volver a')
  })
})

describe('desactivar y reactivar', () => {
  it.each([[true, 'Desactivar', false], [false, 'Reactivar', true]])('activa=%s: confirma antes de llamar', async (active, label, next) => {
    orgs = [{ ...orgs[0], active }]
    const el = await open()
    expect(el.textContent.includes('Desactivada')).toBe(!active)
    await click(button(el, label))
    expect(api.setOrganizationActive).not.toHaveBeenCalled()
    await click(button(dialog(el), label))
    expect(api.setOrganizationActive).toHaveBeenCalledWith({ orgId: 'a', active: next })
  })
})

describe('eliminar organización', () => {
  it('con informes no se puede: ofrece desactivar', async () => {
    api.deleteOrganization.mockResolvedValue({ name: 'Org A', counts: { ...counts, reports: 3 } })
    const el = await open()
    await click(button(el, 'Eliminar organización'))
    expect(dialog(el).textContent).toContain('Esta organización tiene 3 informes emitidos. Desactívala en lugar de eliminarla')
    expect(button(dialog(el), 'Eliminar definitivamente')).toBeUndefined()
    await click(button(dialog(el), 'Desactivar en su lugar'))
    expect(dialog(el).textContent).toContain('¿Desactivar Org A?')
    expect(api.deleteOrganization).toHaveBeenCalledTimes(1)
  })
  it('sin informes exige el nombre exacto y la quita de la lista', async () => {
    api.deleteOrganization.mockImplementation(async ({ mode }) => {
      if (mode === 'summary') return { name: 'Org A', counts }
      orgs = []
    })
    const el = await open()
    await click(button(el, 'Eliminar organización'))
    const go = () => button(dialog(el), 'Eliminar definitivamente')
    await type(dialog(el).querySelector('input'), 'org a')
    expect(go().disabled).toBe(true)
    await type(dialog(el).querySelector('input'), 'Org A')
    await click(go())
    expect(api.deleteOrganization).toHaveBeenLastCalledWith({ orgId: 'a', mode: 'confirm', confirmName: 'Org A' })
    expect(dialog(el).textContent).toContain('Organización eliminada')
    await click(button(dialog(el), 'Cerrar'))
    expect(el.textContent).toContain('Aún no hay organizaciones')
  })
})
