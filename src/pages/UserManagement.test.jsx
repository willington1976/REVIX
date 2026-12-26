// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, cleanup } from '../test/dom'

const users = [
  { id: 'a', name: 'Ana', role: 'admin', orgId: 'EYP' },
  { id: 'b', name: 'Beto', role: 'inspector', orgId: 'EYP', active: true },
  { id: 'c', name: 'Caro', role: 'inspector', orgId: 'EYP', active: false },
]
vi.mock('firebase/firestore', () => ({
  getDocs: vi.fn(async () => ({ docs: users.map(u => ({ id: u.id, data: () => u })) })),
  query: vi.fn(), where: vi.fn(), updateDoc: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ usersCol: vi.fn(), userDoc: vi.fn(), orgsCol: vi.fn() }))
vi.mock('../lib/userAdmin', () => ({ setOrgUserDisabled: vi.fn(), deleteOrgUser: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'a' }, profile: { role: 'admin' }, orgId: 'EYP', orgName: 'Aeropuerto El Alcaraván' }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { default: UserManagement } = await import('./UserManagement')
afterEach(cleanup)

describe('Gestión de usuarios', () => {
  it('"Usuarios activos" no cuenta a los inactivos', async () => {
    const el = await mount(<UserManagement />)
    const label = [...el.querySelectorAll('p')].find(p => p.textContent.startsWith('Usuarios activos'))
    expect(label.previousElementSibling.textContent).toBe('2')
  })
  it('el encabezado de la organización es su nombre, no el id', async () => {
    const el = await mount(<UserManagement />)
    expect(el.querySelector('h2').textContent).toBe('Aeropuerto El Alcaraván')
  })
})
