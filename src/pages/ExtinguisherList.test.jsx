// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup } from '../test/dom'

let docs = []
const auth = { profile: { role: 'admin' }, orgId: 'EYP', readOnly: false }
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async () => ({ docs: docs.map(d => ({ id: d.id, data: () => d })) })),
  query: vi.fn(), orderBy: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false }) }))
vi.mock('../components/AppShell', () => ({ TopBar: ({ right }) => right || null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))

const { default: ExtinguisherList } = await import('./ExtinguisherList')
const render = (url = '/extinguishers') => mount(<MemoryRouter initialEntries={[url]}><ExtinguisherList /></MemoryRouter>)
const ext = (id, over = {}) => ({ id, serial: `S-${id}`, zone: 'Torre', type: 'CO2', capacity: '5', capacityUnit: 'kg', ...over })

beforeEach(() => { docs = [] })
afterEach(cleanup)

describe('Inventario: singular y plural', () => {
  it('1 registrado, 1 vencido', async () => {
    docs = [ext('a', { expiryDate: '2020-01-01' })]
    const text = (await render()).textContent
    expect(text).toContain('1 registrado')
    expect(text).not.toContain('1 registrados')
    expect(text).toContain('1 vencido')
    expect(text).not.toContain('1 vencidos')
  })
  it('2 registrados', async () => {
    docs = [ext('a'), ext('b')]
    expect((await render()).textContent).toContain('2 registrados')
  })
})

describe('Inventario: placa y recarga', () => {
  it('#placa solo si es distinta del serial', async () => {
    docs = [ext('a', { serial: 'Y-1', placa: 'Y-1' }), ext('b', { serial: 'S-2', placa: 'Y-2' })]
    const text = (await render()).textContent
    expect(text).toContain('#Y-2')
    expect(text).not.toContain('#Y-1')
  })
  it('el vencimiento expiryDate se llama Recarga, no Agente', async () => {
    docs = [ext('a', { expiryDate: '2020-01-01' })]
    const text = (await render()).textContent
    expect(text).toContain('Recarga')
    expect(text).not.toContain('Agente')
  })
})

describe('Inventario desde "Ver todos"', () => {
  it('?filter=expired abre con el filtro Vencidos', async () => {
    docs = [ext('viejo', { expiryDate: '2020-01-01' }), ext('nuevo', { expiryDate: '2090-01-01' })]
    const el = await render('/extinguishers?filter=expired')
    expect(el.querySelector('[role="tab"][aria-selected="true"]').textContent).toBe('Vencidos')
    expect(el.textContent).toContain('S-viejo')
    expect(el.textContent).not.toContain('S-nuevo')
  })
})

describe('Inventario: orden', () => {
  it('por placa en orden natural', async () => {
    docs = ['Y-100', 'Y-10', 'Y-99', 'Y-1'].map(p => ext(p, { serial: p }))
    const el = await render()
    expect([...el.querySelectorAll('button span.font-cond')].map(s => s.textContent)).toEqual(['Y-1', 'Y-10', 'Y-99', 'Y-100'])
  })
})
