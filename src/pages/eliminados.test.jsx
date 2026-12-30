// @vitest-environment jsdom
// Los eliminados no cuentan en ninguna parte; la vista "Eliminados" es solo del admin.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, click, button } from '../test/dom'
import { collectAlerts } from '../../functions/alerts.js'
import { deletedClash, notDeleted } from '../utils/deleted'
import { changeLines } from '../lib/changeText'

vi.mock('../../functions/shared/expiry.js', () => import('../utils/expiry.js')) // copia que no está en git
const past = '2020-01-01'
const inventory = [
  { id: 'a', serial: 'VIVO-1', zone: 'Torre', type: 'co2', capacity: '5', capacityUnit: 'lb', expiryDate: past },
  { id: 'b', serial: 'IDO-1', placa: 'P-9', zone: 'Torre', type: 'co2', capacity: '5', capacityUnit: 'lb', expiryDate: past, deleted: true },
]
const archived = { id: 'z', serial: 'ARCH-1', zone: 'Hangar', exactLocation: 'Puerta 2', type: 'co2', capacity: '5', capacityUnit: 'lb',
  purgedByName: 'Ana Admin', purgedAt: { toDate: () => new Date('2026-12-15T10:00:00-05:00'), seconds: 1 }, reason: 'Dado de baja' }
const change = { id: 'c', action: 'delete', byName: 'Luis', at: { toDate: () => new Date('2026-12-14T09:00:00-05:00') }, changes: {} }
let auth
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async (col) => ({ docs: (col === 'purged' ? [archived] : col === 'changes' ? [change] : inventory).map(e => ({ id: e.id, data: () => e })), size: 2 })),
  query: vi.fn((c) => c), orderBy: vi.fn(), collection: () => 'changes',
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: () => 'ext', purgedCol: () => 'purged', extinguisherDoc: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ sites: [], multiple: false, matches: () => true }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))
const { default: ExtinguisherList } = await import('./ExtinguisherList')
const render = (role) => {
  auth = { profile: { role }, orgId: 'orgA', readOnly: false }
  return mount(<MemoryRouter><ExtinguisherList /></MemoryRouter>)
}
afterEach(cleanup)

describe('eliminados', () => {
  it('no aparecen en el inventario ni en sus conteos; el admin los ve en "Eliminados"', async () => {
    const el = await render('admin')
    expect(el.textContent).toContain('VIVO-1')
    expect(el.textContent).not.toContain('IDO-1')
    expect(el.textContent).toContain('1 registrado')
    expect(el.textContent).toContain('1 vencido')
    await click(button(el, 'Eliminados'))
    expect(el.textContent).toContain('IDO-1')
    expect(el.textContent).not.toContain('VIVO-1')
  })
  it('el inspector no tiene la vista', async () => {
    const el = await render('inspector')
    expect(button(el, 'Eliminados')).toBeUndefined()
    expect(el.textContent).not.toContain('Eliminados definitivamente')
  })
  it('"Eliminados definitivamente": quién y cuándo, y al abrir sus datos e historial, sin acciones', async () => {
    const el = await render('admin')
    await click(button(el, 'Eliminados'))
    await act(async () => { await new Promise(r => setTimeout(r)) })
    const section = el.querySelector('section[aria-label="Eliminados definitivamente"]')
    expect(section.textContent).toContain('ARCH-1')
    expect(section.textContent).toContain('Hangar · Puerta 2')
    expect(section.textContent).toContain('Ana Admin · 15/12/2026')
    await click(button(section, 'ARCH-1'))
    await act(async () => { await new Promise(r => setTimeout(r)) })
    const sheet = el.querySelector('[role="dialog"]')
    for (const t of ['Puerta 2', 'Dado de baja', 'Historial de cambios', 'Luis']) expect(sheet.textContent).toContain(t)
    expect(sheet.querySelectorAll('button')).toHaveLength(0)
  })
  it('no generan alertas ni pasan el filtro', () => {
    expect(collectAlerts(inventory).map(a => a.serial)).toEqual(['VIVO-1'])
    expect(inventory.filter(notDeleted)).toHaveLength(1)
  })
  it('su serial o placa no se pueden reutilizar', () => {
    expect(deletedClash(inventory, { serial: 'ido 1' })).toBe('Existe un extintor eliminado con este serial; pide al admin que lo restaure')
    expect(deletedClash(inventory, { serial: 'N', placa: 'p9' })).toContain('esta placa')
    expect(deletedClash(inventory, { serial: 'VIVO-1' })).toBe('')
  })
  it('el historial usa los labels del catálogo y no muestra ids', () => {
    const change = { action: 'update', changes: {
      type: { from: 'pqs_abc', to: 'pqs_bc' }, siteId: { from: 'n', to: 'xx' }, expiryDate: { from: null, to: '2027-01-05' },
      capacityUnit: { from: 'Lbs', to: 'lb' },
    } }
    expect(changeLines(change, [{ id: 'n', name: 'Norte' }])).toEqual(['Sede: Norte → Otra sede', 'Tipo: PQS ABC → PQS BC', 'Próxima recarga (vence): — → 05/01/2027'])
  })
})
