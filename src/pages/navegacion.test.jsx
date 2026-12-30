// @vitest-environment jsdom
// Dónde quedaron las acciones: Hoy, Inventario y Cuenta.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, button } from '../test/dom'

let auth
const as = (role, over = {}) => {
  auth = { user: { uid: 'u', email: 'a@x.com' }, profile: { name: 'Ana', role }, orgId: 'EYP', orgName: 'Org',
    isSuperAdmin: role === 'superadmin', readOnly: false, ...over }
}
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} }, getDocs: vi.fn(async () => ({ docs: [{ id: 'e', data: () => ({}) }] })), getDoc: vi.fn(async () => ({ exists: () => false })), query: vi.fn(), where: vi.fn(), orderBy: vi.fn() }))
vi.mock('firebase/auth', () => ({ updatePassword: vi.fn(), reauthenticateWithCredential: vi.fn(), EmailAuthProvider: {} }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn(), reportsCol: vi.fn(), orgsCol: vi.fn(), draftDoc: vi.fn() }))
vi.mock('../lib/inspectionStore', () => ({ loadInspection: async () => null }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false, sites: [] }) }))
vi.mock('../hooks/useNotifications', () => ({ useNotifications: () => {} }))
vi.mock('../components/AppShell', () => ({ TopBar: ({ right }) => right || null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))

const { default: Dashboard } = await import('./Dashboard')
const { default: ExtinguisherList } = await import('./ExtinguisherList')
const { default: MyAccount } = await import('./MyAccount')
const render = (Page) => mount(<MemoryRouter><Page /></MemoryRouter>)
afterEach(cleanup)

describe('Hoy', () => {
  it.each(['admin', 'inspector'])('%s: inspección del mes y "Nueva inspección", sin Acciones', async (role) => {
    as(role)
    const el = await render(Dashboard)
    expect(el.textContent).toContain('Inspección de ')
    expect(button(el, 'Nueva inspección')).toBeTruthy()
    for (const t of ['Acciones', 'Registrar extintor', 'Usuarios', 'Organización y sedes']) expect(el.textContent).not.toContain(t)
  })
})

describe('Inventario: "Registrar extintor" para admin e inspector', () => {
  it.each(['admin', 'inspector'])('%s', async (role) => {
    as(role)
    expect((await render(ExtinguisherList)).querySelector('[aria-label="Registrar extintor"]')).not.toBeNull()
  })
  it.each([['superadmin', { readOnly: true }]])('no aparece para %s', async (role, over) => {
    as(role, over)
    expect((await render(ExtinguisherList)).querySelector('[aria-label="Registrar extintor"]')).toBeNull()
  })
})

describe('Cuenta: bloque Administración', () => {
  const block = async () => (await render(MyAccount)).querySelector('section[aria-label="Administración"]')
  it('admin', async () => {
    as('admin')
    const el = await block()
    expect(button(el, 'Usuarios')).toBeTruthy()
    expect(button(el, 'Organización y sedes')).toBeTruthy()
    expect(button(el, 'Organizaciones')).toBeUndefined()
  })
  it('superadmin', async () => {
    as('superadmin', { orgId: null })
    const el = await block()
    expect(button(el, 'Usuarios')).toBeTruthy()
    expect(button(el, 'Organizaciones')).toBeTruthy()
    expect(button(el, 'Organización y sedes')).toBeUndefined()
  })
  it('el inspector no lo ve', async () => {
    as('inspector')
    expect(await block()).toBeNull()
  })
})
