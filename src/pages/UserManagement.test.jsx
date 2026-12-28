// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, cleanup, click, button } from '../test/dom'

const users = [
  { id: 'a', name: 'Ana', role: 'admin', orgId: 'EYP' },
  { id: 'b', name: 'Beto', email: 'beto@x.com', role: 'inspector', orgId: 'EYP', active: true },
  { id: 'c', name: 'Caro', role: 'inspector', orgId: 'EYP', active: false },
  { id: 'd', name: 'Dora', role: 'admin', orgId: 'EYP' },
  { id: 'e', name: 'Eli', role: 'inspector', orgId: 'OTRA' },
]
vi.mock('firebase/firestore', () => ({
  getDocs: vi.fn(async () => ({ docs: users.map(u => ({ id: u.id, data: () => u })) })),
  query: vi.fn(), where: vi.fn(), updateDoc: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ usersCol: vi.fn(), userDoc: vi.fn(), orgsCol: vi.fn() }))
vi.mock('../lib/userAdmin', () => ({ setOrgUserDisabled: vi.fn(), deleteOrgUser: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { uid: 'a' }, profile: { role: 'admin' }, orgId: 'EYP', orgName: 'Aeropuerto El Alcaraván' }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { setOrgUserDisabled, deleteOrgUser } = await import('../lib/userAdmin')
const { default: UserManagement } = await import('./UserManagement')
afterEach(cleanup)

describe('Gestión de usuarios', () => {
  it('"Usuarios activos" no cuenta a los inactivos', async () => {
    const el = await mount(<UserManagement />)
    const label = [...el.querySelectorAll('p')].find(p => p.textContent.startsWith('Usuarios activos'))
    expect(label.previousElementSibling.textContent).toBe('4')
  })
  it('el encabezado de la organización es su nombre, no el id', async () => {
    const el = await mount(<UserManagement />)
    expect(el.querySelector('h2').textContent).toBe('Aeropuerto El Alcaraván')
  })
  it('el admin solo tiene menú (con "Eliminar usuario") en inspectores de su empresa', async () => {
    const el = await mount(<UserManagement />)
    const menus = [...el.querySelectorAll('button[aria-label^="Acciones de"]')]
    expect(menus.map(b => b.getAttribute('aria-label'))).toEqual(['Acciones de Beto', 'Acciones de Caro'])
    await click(menus[0])
    expect(button(el, 'Eliminar usuario')).toBeTruthy()
  })
  it('la confirmación muestra nombre, correo y el aviso, y permite desactivar en su lugar', async () => {
    const el = await mount(<UserManagement />)
    await click(el.querySelector('button[aria-label="Acciones de Beto"]'))
    await click(button(el, 'Eliminar usuario'))
    const dialog = el.querySelector('[role="dialog"]').textContent
    expect(dialog).toContain('Beto')
    expect(dialog).toContain('beto@x.com')
    expect(dialog).toContain('Se eliminará su cuenta y ya no podrá entrar. Los informes que hizo se conservan.')
    await click(button(el, 'Desactivar en su lugar'))
    expect(setOrgUserDisabled).not.toHaveBeenCalled()
    await click(button(el.querySelector('[role="dialog"]'), 'Desactivar'))
    expect(setOrgUserDisabled).toHaveBeenCalledWith({ uid: 'b', disabled: true })
    expect(deleteOrgUser).not.toHaveBeenCalled()
  })
})
