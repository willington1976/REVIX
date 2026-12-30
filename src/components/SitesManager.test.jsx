// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mount, cleanup, click, type, button } from '../test/dom'

let sites, counts
vi.mock('firebase/firestore', () => ({
  getDocs: vi.fn(async () => ({ docs: sites.map(s => ({ id: s.id, data: () => s })) })),
  addDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn(),
  query: vi.fn((col) => col), where: vi.fn(),
  getCountFromServer: vi.fn(async (col) => ({ data: () => ({ count: counts[col] }) })),
}))
vi.mock('../lib/paths', () => ({ sitesCol: vi.fn(), siteDoc: (o, id) => id, extinguishersCol: () => 'extinguishers', reportsCol: () => 'reports' }))
vi.mock('./ui/BottomNav', () => ({ BottomNav: () => null }))

const { deleteDoc, updateDoc, getCountFromServer } = await import('firebase/firestore')
const { default: SitesManager } = await import('./SitesManager')

beforeEach(() => {
  vi.clearAllMocks()
  sites = [{ id: 'n', name: 'Norte', active: true }, { id: 's', name: 'Sur', active: true }]
  counts = { extinguishers: 0, reports: 0 }
})
afterEach(cleanup)

async function open(name = 'Norte') {
  const el = await mount(<SitesManager orgId="EYP" />)
  await click(button(el, name))
  return el
}
const dialog = (el) => el.querySelector('[role="dialog"]')

describe('Eliminar sede', () => {
  it('vacía: pide el nombre exacto y la elimina', async () => {
    const el = await open()
    await click(button(el, 'Eliminar sede'))
    const confirm = () => button(dialog(el), 'Eliminar sede')
    expect(dialog(el).textContent).toContain('¿Eliminar la sede Norte?')
    expect(confirm().disabled).toBe(true)
    await type(dialog(el).querySelector('input'), 'Nort')
    expect(confirm().disabled).toBe(true)
    await click(dialog(el).parentElement) // tocar fuera no cierra ni ejecuta
    expect(dialog(el)).not.toBeNull()
    expect(deleteDoc).not.toHaveBeenCalled()
    await type(dialog(el).querySelector('input'), 'Norte')
    await click(confirm())
    expect(deleteDoc).toHaveBeenCalledWith('n')
    expect(dialog(el)).toBeNull()
  })
  it.each([
    [{ extinguishers: 3, reports: 0 }, 'Esta sede tiene 3 extintores. Muévelos o elimínalos definitivamente antes de eliminar la sede'],
    [{ extinguishers: 0, reports: 1 }, 'Esta sede tiene 1 informe: no se puede eliminar. Desactívala.'],
  ])('con datos %o no se elimina y ofrece desactivarla', async (c, message) => {
    counts = c
    const el = await open()
    await click(button(el, 'Eliminar sede'))
    expect(dialog(el)).toBeNull()
    expect(el.querySelector('[role="alert"]').textContent).toBe(message)
    expect(button(el, 'Desactivar sede')).toBeTruthy()
    expect(deleteDoc).not.toHaveBeenCalled()
    expect(updateDoc).not.toHaveBeenCalled()
  })
  it('la última sede no se elimina', async () => {
    sites = [sites[0]]
    const el = await open()
    await click(button(el, 'Eliminar sede'))
    expect(el.textContent).toContain('No se puede eliminar la última sede de la organización')
    expect(getCountFromServer).not.toHaveBeenCalled()
  })
  it('la sede principal no se elimina', async () => {
    sites = [{ id: 'principal', name: 'Central', active: true }, sites[1]]
    const el = await open('Central')
    await click(button(el, 'Eliminar sede'))
    expect(el.textContent).toContain('La sede principal no se puede eliminar')
    expect(getCountFromServer).not.toHaveBeenCalled()
  })
  it('sin conexión no se asume que está vacía', async () => {
    getCountFromServer.mockRejectedValueOnce(new Error('offline'))
    const el = await open()
    await click(button(el, 'Eliminar sede'))
    expect(dialog(el)).toBeNull()
    expect(el.textContent).toContain('No se pudo revisar la sede')
    expect(deleteDoc).not.toHaveBeenCalled()
  })
})
