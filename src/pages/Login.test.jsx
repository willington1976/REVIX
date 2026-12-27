// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act } from 'react'
import { mount, cleanup, click, button, type } from '../test/dom'

const send = vi.fn()
vi.mock('firebase/auth', () => ({ sendPasswordResetEmail: send }))
vi.mock('../firebase', () => ({ auth: {} }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ login: vi.fn() }) }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))

const { auth } = await import('../firebase')
const { default: Login } = await import('./Login')

const GENERIC = 'Si el correo está registrado en REVIX, te llegará un enlace para crear una nueva contraseña. Revisa también la carpeta de spam.'
const submit = (el) => click(el.querySelector('button[type="submit"]'))
const open = async (email) => {
  const el = await mount(<Login />)
  await type(el.querySelector('#login-email'), email)
  await click(button(el, '¿Olvidaste tu contraseña?'))
  return el
}

beforeEach(() => { send.mockReset().mockResolvedValue() }) // con llaves: devolver el mock lo ejecutaría como limpieza
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks() })

describe('Olvidé mi contraseña', () => {
  it('precarga el correo y vuelve al ingreso', async () => {
    const el = await open('ana@x.com')
    expect(el.querySelector('#reset-email').value).toBe('ana@x.com')
    await click(button(el, 'Volver al ingreso'))
    expect(el.querySelector('#login-password')).toBeTruthy()
  })
  it('formato inválido muestra el error y no llama a Firebase', async () => {
    const el = await open('ana@x')
    await submit(el)
    expect(el.textContent).toContain('Escribe un correo válido')
    expect(send).not.toHaveBeenCalled()
  })
  it('correo válido: llama a Firebase en español y muestra el mensaje genérico', async () => {
    const el = await open(' ana@x.com ')
    await submit(el)
    expect(send).toHaveBeenCalledWith(auth, 'ana@x.com')
    expect(auth.languageCode).toBe('es')
    expect(el.querySelector('[role="status"]').textContent).toBe(GENERIC)
  })
  it('correo inexistente: el MISMO mensaje', async () => {
    send.mockRejectedValue({ code: 'auth/user-not-found' })
    const el = await open('nadie@x.com')
    await submit(el)
    expect(el.querySelector('[role="status"]').textContent).toBe(GENERIC)
    expect(el.querySelector('[role="alert"]')).toBeNull()
  })
  it.each([
    ['auth/too-many-requests', 'Hiciste muchos intentos. Espera unos minutos'],
    ['auth/network-request-failed', 'Necesitas conexión a internet para recuperar tu contraseña'],
  ])('%s muestra su error', async (code, text) => {
    send.mockRejectedValue({ code })
    const el = await open('ana@x.com')
    await submit(el)
    expect(el.querySelector('[role="alert"]').textContent).toBe(text)
    expect(el.querySelector('[role="status"]')).toBeNull()
  })
  it('sin conexión no llama a Firebase', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const el = await open('ana@x.com')
    await submit(el)
    expect(el.textContent).toContain('Necesitas conexión a internet')
    expect(send).not.toHaveBeenCalled()
  })
  it('el botón queda deshabilitado 60 s, también al salir y volver', async () => {
    vi.useFakeTimers()
    const el = await open('ana@x.com')
    const btn = () => el.querySelector('button[type="submit"]')
    const wait = async (s) => { for (let i = 0; i < s; i++) await act(() => vi.advanceTimersByTimeAsync(1000)) }
    await submit(el)
    expect(btn().disabled).toBe(true)
    expect(btn().textContent).toBe('Reenviar en 60 segundos')
    await click(button(el, 'Volver al ingreso'))
    await click(button(el, '¿Olvidaste tu contraseña?'))
    expect(btn().disabled).toBe(true)
    await wait(59)
    expect(btn().textContent).toBe('Reenviar en 1 segundo')
    await wait(1)
    expect(btn().disabled).toBe(false)
    expect(btn().textContent).toBe('Enviar enlace')
  })
})
