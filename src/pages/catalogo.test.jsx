// @vitest-environment jsdom
// El catálogo en pantalla: sugerencias por agente, intervalo obligatorio en PQS, búsqueda y "Actualizar catálogo".
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, type, click, button } from '../test/dom'

const auth = { user: { uid: 'u' }, profile: { role: 'admin', name: 'Ana' }, orgId: 'orgA', orgName: 'Org A', readOnly: false, sites: [] }
let inventory = []
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async () => ({ docs: inventory.map(e => ({ id: e.id, data: () => e })), size: inventory.length })),
  query: vi.fn(), orderBy: vi.fn(), doc: vi.fn(() => ({ id: 'nuevo' })), serverTimestamp: () => ({}),
}))
vi.mock('../lib/extinguisherWrite', () => ({ writeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../lib/offlineWrite', () => ({ commit: (p) => p }))
vi.mock('../lib/userAdmin', () => ({ migrateCatalog: vi.fn(async ({ apply }) => ({ applied: apply,
  changes: [{ orgName: 'Org A', label: 'P1', field: 'type', from: 'PQS', to: 'pqs_abc' }, { orgName: 'Org A', label: 'P2', field: 'type', from: 'PQS', to: 'pqs_abc' }],
  unknown: [{ orgName: 'Org A', label: 'P3', field: 'type', from: 'Halón 1301' }] })) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ sites: [], siteId: '', site: null, multiple: false, matches: () => true }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('qrcode.react', () => ({ QRCodeCanvas: () => null }))

const { writeExtinguisher } = await import('../lib/extinguisherWrite')
const { default: ExtinguisherForm } = await import('./ExtinguisherForm')
const { default: ExtinguisherList } = await import('./ExtinguisherList')
const { default: UpdateCatalog } = await import('../components/UpdateCatalog')
const { migrateCatalog } = await import('../lib/userAdmin')
const render = (node) => mount(<MemoryRouter>{node}</MemoryRouter>)
beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

const byLabel = (el, text) => [...el.querySelectorAll('label')].find(l => l.textContent === text).parentElement
const control = (el, text) => byLabel(el, text).querySelector('input, select')
const suggestions = (el) => [...el.querySelectorAll('datalist option')].map(o => o.value)

describe('formulario', () => {
  it('sugiere capacidades, unidad e intervalo según el agente, y deja escribir otro valor', async () => {
    const el = await render(<ExtinguisherForm />)
    const tipo = control(el, 'Tipo *'), hydro = control(el, 'Intervalo hidrostático')
    await type(tipo, 'solkaflam')
    expect(suggestions(el)).toEqual(['2500', '3000', '3700', '4000', '7000', '9000'])
    expect([control(el, 'Unidad').value, hydro.value]).toEqual(['g', '12'])
    await type(tipo, 'agua')
    expect(suggestions(el)).toEqual(['2', '3', '5', '6', '9'])
    expect([control(el, 'Unidad').value, hydro.value]).toEqual(['L', '5'])
    await type(tipo, 'halotron')
    expect(suggestions(el)).toEqual([])
    await type(control(el, 'Capacidad *'), '7.5')
    expect(control(el, 'Capacidad *').value).toBe('7.5')
    expect(el.textContent).not.toMatch(/acero|cartucho/i)
  })
  it('PQS obliga a elegir el intervalo; se guardan los códigos', async () => {
    inventory = []
    const el = await render(<ExtinguisherForm />)
    await type(el.querySelector('input[placeholder="EXT-001"]'), 's-1')
    await type(el.querySelector('input[placeholder^="Ej: Bodega"]'), 'torre')
    await type(el.querySelector('input[placeholder^="Frente a puerta"]'), 'puerta 1')
    await type(control(el, 'Tipo *'), 'purple_k')
    await type(control(el, 'Capacidad *'), '20')
    expect(control(el, 'Intervalo hidrostático').value).toBe('')
    await click(button(el, 'Guardar y generar QR'))
    expect(el.textContent).toContain('Elige el intervalo')
    expect(writeExtinguisher).not.toHaveBeenCalled()
    await type(control(el, 'Intervalo hidrostático'), 'no_aplica')
    await type(control(el, 'Homologación'), 'sin_holograma')
    await click(button(el, 'Guardar y generar QR'))
    expect(writeExtinguisher.mock.calls[0][3]).toMatchObject({ type: 'purple_k', capacity: '20', capacityUnit: 'lb', hydroIntervalYears: 'no_aplica', homolograma: 'sin_holograma' })
  })
})

describe('inventario', () => {
  const ext = (id, type_) => ({ id, serial: `S-${id}`, zone: 'Torre', type: type_, capacity: '5', capacityUnit: 'lb' })
  it('muestra el label y busca por label, pdf o excel (valores viejos y nuevos)', async () => {
    inventory = [ext('1', 'PQS (Polvo Químico Seco)'), ext('2', 'agente_humectante'), ext('3', 'polvo_d')]
    const el = await render(<ExtinguisherList />)
    expect(el.textContent).toContain('PQS ABC')
    const search = el.querySelector('input[aria-label="Buscar"]')
    for (const [q, serial] of [['abc', 'S-1'], ['humectante', 'S-2'], ['polvo clase d', 'S-3']]) {
      await type(search, q)
      expect([q, [...el.textContent.matchAll(/S-\d/g)].map(m => m[0])]).toEqual([q, [serial]])
    }
  })
})

describe('actualizar catálogo', () => {
  it('simula al abrir, cuenta por conversión y aplicar exige escribir ACTUALIZAR', async () => {
    const el = await render(<UpdateCatalog />)
    expect(migrateCatalog.mock.calls).toEqual([[{ apply: false }]])
    expect(el.textContent).toContain('tipo: “PQS” → “pqs_abc”2')
    expect(el.textContent).toContain('1 sin conversión')
    await click(button(el, 'Aplicar cambios'))
    expect(button(document.body, 'Actualizar').disabled).toBe(true)
    await type(document.body.querySelector('[role="dialog"] input'), 'ACTUALIZAR')
    await click(button(document.body, 'Actualizar'))
    expect(migrateCatalog).toHaveBeenCalledWith({ apply: true })
  })
})
