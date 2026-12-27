// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, type, click, button } from '../test/dom'

const login = vi.fn()
const updatePassword = vi.fn(async () => {})
vi.mock('firebase/auth', () => ({ updatePassword, reauthenticateWithCredential: vi.fn(async () => {}), EmailAuthProvider: { credential: vi.fn() } }))
vi.mock('../firebase', () => ({ auth: {} }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ login, user: { email: 'a@x.com' }, profile: { name: 'Ana', role: 'admin' }, orgName: 'Org' }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { default: Login } = await import('./Login')
const { default: MyAccount } = await import('./MyAccount')
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Mi cuenta: mínimo 10 caracteres', () => {
  async function change(nw) {
    const el = await mount(<MemoryRouter><MyAccount /></MemoryRouter>)
    const [cur, next, conf] = el.querySelectorAll('input')
    await type(cur, 'actual-123456'); await type(next, nw); await type(conf, nw)
    await click(button(el, 'Actualizar contraseña'))
    return el
  }
  it('con 9 se rechaza', async () => {
    const el = await change('123456789')
    expect(el.querySelector('[role="alert"]').textContent).toBe('Mínimo 10 caracteres')
    expect(updatePassword).not.toHaveBeenCalled()
  })
  it('con 10 se cambia', async () => {
    await change('1234567890')
    expect(updatePassword).toHaveBeenCalled()
  })
  it('muestra el texto de ayuda', async () => {
    const el = await mount(<MemoryRouter><MyAccount /></MemoryRouter>)
    expect(el.textContent).toContain('Mínimo 10 caracteres')
  })
})

describe('Login', () => {
  async function submit(code) {
    login.mockRejectedValueOnce({ code })
    const el = await mount(<MemoryRouter><Login /></MemoryRouter>)
    await type(el.querySelector('#login-email'), 'a@x.com')
    await type(el.querySelector('#login-password'), 'x')
    await click(button(el, 'Ingresar'))
    return el.querySelector('[role="alert"]').textContent
  }
  it('cuenta desactivada tiene su mensaje', async () => {
    expect(await submit('auth/user-disabled')).toBe('Tu cuenta está desactivada. Comunícate con el administrador de tu empresa.')
  })
  it('los demás errores conservan el mensaje', async () => {
    expect(await submit('auth/invalid-credential')).toBe('Correo o contraseña incorrectos')
  })
})
