// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, type, click, button } from '../test/dom'
import { EXTINGUISHER_SCHEMA, shapeOf } from '../test/extinguisherSchema'

const auth = { user: { uid: 'u' }, profile: { role: 'admin', name: 'Ana' }, orgId: 'orgA', orgName: 'Org A', readOnly: false, sites: [] }
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async () => ({ docs: [] })), query: vi.fn(), orderBy: vi.fn(),
  doc: vi.fn(() => ({ id: 'nuevo' })), serverTimestamp: () => ({}),
}))
vi.mock('../lib/extinguisherWrite', () => ({ writeExtinguisher: vi.fn(async () => {}) }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../lib/offlineWrite', () => ({ commit: (p) => p }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ sites: [], siteId: '', site: null, multiple: false, matches: () => true }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null, AppFooter: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))
vi.mock('qrcode.react', () => ({ QRCodeCanvas: () => null }))

const { writeExtinguisher } = await import('../lib/extinguisherWrite')
const { default: ExtinguisherList } = await import('./ExtinguisherList')
const { default: ExtinguisherForm } = await import('./ExtinguisherForm')
const render = (node) => mount(<MemoryRouter>{node}</MemoryRouter>)
afterEach(cleanup)

describe('Inventario: botón Importar', () => {
  it.each([['admin', false, true], ['superadmin', true, true], ['inspector', false, false]])('%s', async (role, readOnly, visible) => {
    Object.assign(auth, { profile: { role }, readOnly })
    expect(!!button(await render(<ExtinguisherList />), 'Importar')).toBe(visible)
  })
})

describe('Formulario manual: esquema que replica la importación', () => {
  it('guarda exactamente estos campos y tipos', async () => {
    Object.assign(auth, { profile: { role: 'admin', name: 'Ana' }, readOnly: false })
    const el = await render(<ExtinguisherForm />)
    await type(el.querySelector('input[placeholder="EXT-001"]'), 's-1')
    await type(el.querySelector('input[placeholder^="Ej: Bodega"]'), 'torre')
    await type(el.querySelector('select'), 'co2')
    await type(el.querySelector('input[placeholder="5"]'), '10')
    await click(button(el, 'Guardar y generar QR'))
    expect(el.textContent).toContain('Campo obligatorio') // falta la ubicación exacta
    expect(writeExtinguisher).not.toHaveBeenCalled()
    await type(el.querySelector('input[placeholder^="Frente a puerta"]'), 'puerta 1')
    await click(button(el, 'Guardar y generar QR'))
    expect(shapeOf(writeExtinguisher.mock.calls[0][3])).toEqual(EXTINGUISHER_SCHEMA)
  })
})
