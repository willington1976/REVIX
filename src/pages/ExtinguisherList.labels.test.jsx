// @vitest-environment jsdom
// El botón "Etiquetas QR (PDF)": una página por extintor visible, en el orden de la lista.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, type, click, button } from '../test/dom'
import { decodePage } from '../test/pdfQr'

const docs = [
  { id: 'idCien', serial: 'Y-100', zone: 'Torre', expiryDate: '2020-01-01' },
  { id: 'idDos', serial: 'Y-2', zone: 'Torre', expiryDate: '2020-01-01' },
  { id: 'idOtro', serial: 'Y-3', zone: 'Bodega', expiryDate: '2090-01-01' },
  { id: 'idIdo', serial: 'Y-1', zone: 'Torre', expiryDate: '2020-01-01', deleted: true }, // nunca lleva etiqueta
]
let auth, pdf
vi.mock('firebase/firestore', () => ({
  onSnapshot: (q, _o, next) => { import('firebase/firestore').then(f => f.getDocs(q)).then(next); return () => {} },
  getDocs: vi.fn(async () => ({ docs: docs.map(d => ({ id: d.id, data: () => d })) })),
  query: vi.fn(), orderBy: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false }) }))
vi.mock('../components/AppShell', () => ({ TopBar: () => null }))
vi.mock('../components/ui/BottomNav', () => ({ BottomNav: () => null }))
vi.mock('../utils/qrLabels', async (original) => {
  const real = await original()
  return { buildLabelsPDF: (...args) => { pdf = real.buildLabelsPDF(...args); pdf.save = vi.fn(); return pdf } }
})

const { default: ExtinguisherList } = await import('./ExtinguisherList')
const render = () => mount(<MemoryRouter><ExtinguisherList /></MemoryRouter>)
const ids = () => Array.from({ length: pdf.getNumberOfPages() }, (_, i) => decodePage(pdf, i + 1).split(':')[2])

beforeEach(() => { auth = { profile: { role: 'admin' }, orgId: 'EYP', readOnly: false }; pdf = null })
afterEach(cleanup)

describe('Etiquetas QR por lote', () => {
  it('respeta el orden, el filtro y la búsqueda', async () => {
    const el = await render()
    const print = async () => { await click(button(el, 'Etiquetas QR (PDF)')); await vi.waitFor(() => expect(pdf?.save).toHaveBeenCalled()) }
    await print()
    expect(ids()).toEqual(['idDos', 'idOtro', 'idCien'])
    await click(button(el, 'Vencidos')); pdf = null
    await print()
    expect(ids()).toEqual(['idDos', 'idCien'])
    await type(el.querySelector('input'), 'y-100'); pdf = null
    await print()
    expect(ids()).toEqual(['idCien'])
  })
  it.each([
    ['inspector', { profile: { role: 'inspector' }, orgId: 'EYP', readOnly: false }],
    ['modo soporte', { profile: { role: 'superadmin' }, orgId: 'EYP', readOnly: true }],
  ])('no aparece para %s', async (_, value) => {
    auth = value
    expect(button(await render(), 'Etiquetas QR')).toBeUndefined()
  })
})
