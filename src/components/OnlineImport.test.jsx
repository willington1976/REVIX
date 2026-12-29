// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup } from '../test/dom'

vi.mock('../pages/ImportInventory', () => ({ default: () => <p>pantalla de importar</p> }))
vi.mock('./AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
const { default: OnlineImport } = await import('./OnlineImport')

const setOnline = (value) => {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true })
  return act(async () => window.dispatchEvent(new Event(value ? 'online' : 'offline')))
}
afterEach(async () => { await cleanup(); await setOnline(true) })

describe('Importar sin conexión', () => {
  it('avisa sin pedir la pantalla; al volver la señal la abre y ya no la quita', async () => {
    await setOnline(false)
    const el = await mount(<MemoryRouter><OnlineImport /></MemoryRouter>)
    expect(el.textContent).toContain('Importar requiere conexión a internet')
    await setOnline(true)
    await vi.waitFor(() => expect(el.textContent).toContain('pantalla de importar'))
    await setOnline(false)
    expect(el.textContent).toContain('pantalla de importar')
  })
})
