// @vitest-environment jsdom
// El menú lateral lleva a los mismos sitios que la barra inferior, más la administración de Cuenta.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup } from '../../test/dom'

let auth
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }))
const { BottomNav } = await import('./BottomNav')
const { SideNav } = await import('./SideNav')

const hrefs = async (Nav, path = '/') => {
  const el = await mount(<MemoryRouter initialEntries={[path]}><Nav /></MemoryRouter>)
  return [...el.querySelectorAll('a')].map(a => a.getAttribute('href'))
}
afterEach(cleanup)

const main = ['/', '/extinguishers', '/reports', '/account']
describe('menú lateral', () => {
  it.each([
    ['inspector', {}, main, []],
    ['admin', {}, main, ['/users', '/sites']],
    ['superadmin', { orgId: null }, ['/', '/account'], ['/users', '/organizations']],
    ['superadmin', { readOnly: true }, main, ['/organizations']],
  ])('%s %o', async (role, over, shared, admin) => {
    auth = { user: {}, profile: { role }, orgId: 'EYP', orgName: 'Org', isSuperAdmin: role === 'superadmin', readOnly: false, ...over }
    expect(await hrefs(BottomNav)).toEqual(shared)
    expect(await hrefs(SideNav)).toEqual([...shared, ...admin])
  })
  it('se oculta en la inspección y sin sesión', async () => {
    auth = { user: {}, profile: { role: 'admin' }, orgId: 'EYP' }
    expect(await hrefs(SideNav, '/inspect')).toEqual([])
    auth = { user: null }
    expect(await hrefs(SideNav)).toEqual([])
  })
})
