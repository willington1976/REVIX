// @vitest-environment jsdom
// El botón "Crear usuario" debe llamar a la Cloud Function, nunca crear la cuenta desde el navegador.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'

const callable = vi.fn(async () => ({ data: { uid: 'nuevo' } }))
const httpsCallable = vi.fn(() => callable)
const createUserWithEmailAndPassword = vi.fn()
vi.mock('firebase/functions', () => ({ httpsCallable }))
vi.mock('firebase/auth', () => ({ createUserWithEmailAndPassword, getAuth: vi.fn(), connectAuthEmulator: vi.fn() }))
vi.mock('../firebase', () => ({ functions: 'functions', firebaseConfig: {}, USE_EMULATORS: false }))
vi.mock('./AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { default: NewUserForm } = await import('./NewUserForm')

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let el, root
beforeEach(() => {
  vi.clearAllMocks()
  el = document.body.appendChild(document.createElement('div'))
  root = createRoot(el)
})
afterEach(() => { act(() => root.unmount()); el.remove() })

async function submit(password, [name, mail] = ['Pedro García', 'pedro@empresa.com']) {
  await act(async () => root.render(<NewUserForm ownOrgId="orgA" />))
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  const values = [name, mail, password]
  await act(async () => el.querySelectorAll('input').forEach((input, i) => {
    setValue.call(input, values[i])
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }))
  const button = [...el.querySelectorAll('button')].find(b => b.textContent === 'Crear usuario')
  await act(async () => button.click())
}

describe('NewUserForm', () => {
  it('el envío llama a createOrgUser y no al SDK de Auth del cliente', async () => {
    await submit('1234567890')
    expect(httpsCallable).toHaveBeenCalledWith('functions', 'createOrgUser')
    expect(callable).toHaveBeenCalledWith({ name: 'Pedro García', email: 'pedro@empresa.com', password: '1234567890', role: 'inspector', orgId: 'orgA' })
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled()
  })
  it('envía el nombre y el correo normalizados', async () => {
    await submit('1234567890', [' ana   DE LA cruz ', ' Ana.Cruz@Empresa.com '])
    expect(callable).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ana de la Cruz', email: 'ana.cruz@empresa.com' }))
  })
  it('si el servidor falla, muestra el mensaje sin "[409]" y el botón vuelve a su estado normal', async () => {
    callable.mockRejectedValueOnce(Object.assign(new Error('Ese correo ya pertenece a un usuario de REVIX [409]'), { code: 'functions/already-exists' }))
    await submit('1234567890')
    expect(el.querySelector('[role="alert"]').textContent).toBe('Ese correo ya pertenece a un usuario de REVIX')
    const button = [...el.querySelectorAll('button')].find(b => b.textContent === 'Crear usuario')
    expect(button.disabled).toBe(false)
  })
  it('con 9 caracteres avisa y no llama a nada', async () => {
    await submit('123456789')
    expect(el.querySelector('[role="alert"]').textContent).toBe('La contraseña debe tener mínimo 10 caracteres')
    expect(callable).not.toHaveBeenCalled()
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled()
  })
})
