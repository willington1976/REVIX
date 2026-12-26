// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, click } from '../test/dom'

let docs = []
vi.mock('firebase/firestore', () => ({ getDocs: vi.fn(async () => ({ docs: docs.map(d => ({ id: d.id, data: () => d })) })) }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ orgId: 'EYP', orgName: 'Aeropuerto El Alcaraván' }) }))
globalThis.Notification = { permission: 'denied' }

const { default: AlertsBanner } = await import('./AlertsBanner')
afterEach(cleanup)

const open = async () => {
  const el = await mount(<MemoryRouter><AlertsBanner /></MemoryRouter>)
  await click(el.querySelector('button'))
  return el
}

describe('AlertsBanner sin ids internos', () => {
  it('muestra la placa (o el serial), la zona y el nombre de la organización', async () => {
    docs = [
      { id: 'k3J9abcDEF', serial: 'S-1', placa: 'Y-7', zone: 'Plataforma', expiryDate: '2020-01-01' },
      { id: 'zz81QWERTY', serial: 'S-2', zone: 'Torre', expiryDate: '2020-01-01' },
    ]
    const text = (await open()).textContent
    for (const s of ['Y-7', 'S-2', 'Plataforma', 'Aeropuerto El Alcaraván']) expect(text).toContain(s)
    for (const s of ['EYP', 'k3J9abcDEF', 'zz81QWERTY']) expect(text).not.toContain(s)
  })
})

describe('AlertsBanner cuenta extintores y resume', () => {
  const item = (i, over) => ({ id: `id${i}`, serial: `S-${i}`, zone: 'Torre', type: 'CO2', ...over })
  const recarga = { expiryDate: '2020-01-01' }, hydro = { lastHydroTest: '2000-01-01' }

  it('104 extintores con 106 vencimientos cuentan 104, con resumen, 5 críticos y "Ver todos"', async () => {
    docs = [
      ...Array.from({ length: 100 }, (_, i) => item(i, recarga)),
      item(100, { ...recarga, ...hydro }), item(101, { ...recarga, ...hydro }),
      item(102, hydro), item(103, { expiryDate: '2001-01-01' }),
    ]
    const el = await open()
    expect(el.textContent).toContain('104 EXTINTORES VENCIDOS')
    expect(el.querySelector('button span').textContent).toBe('104')
    expect(el.textContent).toContain('103 recargas vencidas · 3 pruebas hidrostáticas vencidas')
    const rows = el.querySelectorAll('[data-row]')
    expect(rows).toHaveLength(5)
    expect(rows[0].textContent).toContain('S-103') // el de más días vencido primero
    expect(el.querySelector('a').getAttribute('href')).toBe('/extinguishers?filter=expired')
  })
  it('con 5 o menos se listan todos los vencimientos, sin enlace', async () => {
    docs = [item(1, { ...recarga, ...hydro }), item(2, recarga)]
    const el = await open()
    expect(el.textContent).toContain('2 EXTINTORES VENCIDOS')
    expect(el.querySelectorAll('[data-row]')).toHaveLength(3)
    expect(el.querySelector('a')).toBeNull()
  })
})
