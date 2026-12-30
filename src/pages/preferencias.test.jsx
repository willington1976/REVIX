// @vitest-environment jsdom
// Preferencia de vibración, "Probar vibración" y barra inferior persistente.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, cleanup, click, button } from '../test/dom'
import { vibrate, setVibrationEnabled, ERROR_PULSE } from '../lib/motion'

vi.mock('../contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: { uid: 'u', email: 'a@b.co' }, profile: { role: 'inspector', name: 'Ana' }, orgId: 'EYP', orgName: 'Org', sites: [] }),
}))
vi.mock('../firebase', () => ({ auth: {} }))
vi.mock('./Dashboard', () => ({ default: () => <p>hoy</p> }))
vi.mock('./Login', () => ({ default: () => null }))
vi.mock('./Reports', () => ({ default: () => <p>informes</p> }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, SupportBanner: () => null, SUPPORT_BAR_H: 0 }))
vi.mock('../components/OnlineImport', () => ({ default: () => null }))
vi.mock('../components/SyncStatus', () => ({ default: () => null }))
vi.mock('../components/UpdatePrompt', () => ({ default: () => null }))
vi.mock('../components/ui/SideNav', () => ({ SideNav: () => null }))
const { default: App } = await import('../App')
const { default: MyAccount } = await import('./MyAccount')
const { MemoryRouter } = await import('react-router-dom')

const account = () => mount(<MemoryRouter><MyAccount /></MemoryRouter>)
const phone = (vibrateFn) => vi.stubGlobal('navigator', vibrateFn ? { vibrate: vibrateFn } : {})
const DENIED = 'Este dispositivo o navegador no permite vibrar'
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

describe('preferencia de vibración', () => {
  it('desactivada no deja vibrar nada', async () => {
    const spy = vi.fn(() => true)
    phone(spy)
    const el = await account()
    const toggle = el.querySelector('[role="switch"]')
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await click(toggle)
    vibrate(30); vibrate(ERROR_PULSE)
    await click(button(el, 'Probar vibración'))
    expect(spy).not.toHaveBeenCalled()
    setVibrationEnabled(true)
    vibrate(30)
    expect(spy).toHaveBeenCalledWith(30)
  })
  it('"Probar vibración" vibra 200ms', async () => {
    const spy = vi.fn(() => true)
    phone(spy)
    const el = await account()
    await click(button(el, 'Probar vibración'))
    expect(spy).toHaveBeenCalledWith(200)
    expect(el.textContent).not.toContain(DENIED)
  })
  it.each([['sin la API', null], ['si devuelve false', () => false]])('%s muestra el mensaje y no falla', async (_, fn) => {
    phone(fn)
    const el = await account()
    await click(button(el, 'Probar vibración'))
    expect(el.textContent).toContain(DENIED)
    expect(() => vibrate(30)).not.toThrow()
  })
})

describe('barra inferior', () => {
  it('es el mismo nodo al cambiar de pestaña y la línea se mueve', async () => {
    const el = await mount(<App />)
    const nav = el.querySelector('nav[aria-label="Principal"]')
    const line = nav.querySelector('[data-indicator]')
    for (const [href, x] of [['/reports', 200], ['/account', 300], ['/', 0]]) {
      await click(nav.querySelector(`a[href="${href}"]`))
      await vi.waitFor(() => expect(line.style.transform).toBe(`translateX(${x}%)`))
      expect(el.querySelector('nav[aria-label="Principal"]')).toBe(nav)
    }
  })
})
