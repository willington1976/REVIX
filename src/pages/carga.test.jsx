// @vitest-environment jsdom
// Estados de carga: esqueletos mientras no hay nada, caché al instante y 0 solo cuando es verdad.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, unmountAll } from '../test/dom'
import { clearLive } from '../lib/liveQuery'

let push // entrega un snapshot a la suscripción
let subscriptions, stopped
vi.mock('firebase/firestore', () => ({
  onSnapshot: (_q, _o, next) => { subscriptions++; push = next; return () => { stopped++ } },
  query: vi.fn(), orderBy: vi.fn(),
}))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ profile: { role: 'admin' }, orgId: 'EYP', readOnly: false }) }))
vi.mock('../hooks/useSiteSelection', () => ({ useSiteSelection: () => ({ matches: () => true, multiple: false }) }))
vi.mock('../components/AppShell', () => ({ TopBar: ({ right }) => right || null }))

const { default: ExtinguisherList } = await import('./ExtinguisherList')
const render = () => mount(<MemoryRouter><ExtinguisherList /></MemoryRouter>)
const snap = (list, fromCache = false) => ({ docs: list.map(d => ({ id: d.id, data: () => d })), metadata: { fromCache } })
const emit = (...args) => act(async () => push(snap(...args)))
const skeleton = (el) => el.querySelector('[role="status"][aria-busy="true"]')
const ext = { id: 'a', serial: 'S-a', zone: 'Torre', type: 'CO2', capacity: '5', capacityUnit: 'kg' }

beforeEach(() => { subscriptions = 0; stopped = 0 })
afterEach(cleanup)

describe('Inventario: estados de carga', () => {
  it('cargando: esqueletos y ningún contador', async () => {
    const el = await render()
    expect(skeleton(el)).not.toBeNull()
    expect(el.textContent).not.toMatch(/registrado|Cargando inventario|Sin resultados/)
  })
  it('vacío desde la caché con conexión: todavía no es "no hay datos"', async () => {
    const el = await render()
    await emit([], true)
    expect(skeleton(el)).not.toBeNull()
    expect(el.textContent).not.toContain('0 registrados')
  })
  it('con datos en caché: la lista sale sin esqueleto', async () => {
    const el = await render()
    await emit([ext], true)
    expect(skeleton(el)).toBeNull()
    expect(el.textContent).toContain('S-a')
  })
  it('vacío real: estado vacío', async () => {
    const el = await render()
    await emit([])
    expect(skeleton(el)).toBeNull()
    expect(el.textContent).toContain('0 registrados')
    expect(el.textContent).toContain('Sin resultados')
  })
  it('al volver a la pantalla no se relee ni hay esqueleto; al cambiar de sesión se suelta', async () => {
    await render()
    await emit([ext])
    unmountAll()
    const el = await render()
    expect(skeleton(el)).toBeNull()
    expect(el.textContent).toContain('S-a')
    expect(subscriptions).toBe(1)
    clearLive()
    expect(stopped).toBe(1)
  })
})
