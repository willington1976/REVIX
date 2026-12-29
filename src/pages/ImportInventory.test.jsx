// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, type, click, button } from '../test/dom'

const importExtinguishers = vi.fn(async ({ mode }) => mode === 'confirm'
  ? { created: 1, withErrors: 1, zonesCreated: [] }
  : { ready: 1, withErrors: 1, newZones: [], warnings: [{ row: 3, field: 'capacity', message: 'Capacidad inusual' }], errors: [{ row: 4, field: 'serial', message: 'Ya existe en el inventario', duplicate: true }] })
const undoImport = vi.fn(async () => ({ removed: 1 }))
vi.mock('../lib/inventoryImport', () => ({
  importExtinguishers, undoImport,
  recentImports: async () => [{ id: 'import-000001', fileName: 'viejo.xlsx', status: 'done', created: 1, createdAt: { toDate: () => new Date(), toMillis: () => Date.now() } }],
}))
vi.mock('../lib/inventoryExcel', () => ({ MAX_ROWS: 1000, headerOf: (k) => k, buildTemplate: vi.fn(), readInventory: async () => ({ rows: [{ row: 3 }, { row: 4 }], formulas: [] }) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ profile: { role: 'admin' }, orgId: 'orgA', orgName: 'Org A', sites: [], refreshOrg: vi.fn() }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))

const { default: ImportInventory } = await import('./ImportInventory')
afterEach(cleanup)

describe('Importar inventario', () => {
  it('simula, confirma con la hoja y deshace escribiendo DESHACER', async () => {
    const el = await mount(<MemoryRouter><ImportInventory /></MemoryRouter>)
    const input = el.querySelector('input[type="file"]')
    Object.defineProperty(input, 'files', { value: [new File([''], 'inv.xlsx')], configurable: true })
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })))
    expect(el.textContent).toContain('Ya existe en el inventario')
    expect(el.textContent).toContain('Revisa antes de importar')
    expect(el.textContent).toContain('Capacidad inusual')
    expect(importExtinguishers.mock.calls[0][0].mode).toBe('dryRun')

    await click(button(el, 'Aprobar e importar'))
    await click(button(el.querySelector('[role="dialog"]'), 'Importar'))
    expect(importExtinguishers.mock.calls[1][0]).toMatchObject({ mode: 'confirm', fileName: 'inv.xlsx', importId: expect.any(String) })
    expect(el.textContent).toContain('1 extintor creado · 1 fila con errores')

    await click(button(el, 'Deshacer'))
    const dialog = el.querySelector('[role="dialog"]')
    expect(button(dialog, 'Deshacer').disabled).toBe(true)
    await type(dialog.querySelector('input'), 'DESHACER')
    await click(button(dialog, 'Deshacer'))
    expect(undoImport).toHaveBeenCalledWith({ orgId: 'orgA', importId: 'import-000001' })
  })
})
