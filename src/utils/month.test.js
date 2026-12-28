import { describe, it, expect } from 'vitest'
import { coverage, daysLeftLabel, monthInfo } from './month'
import { inTab } from './inventoryTabs'

const at = (iso) => monthInfo(new Date(iso))

describe('monthInfo en hora de Bogotá', () => {
  it('mitad de mes', () => expect(at('2026-12-15T12:00:00-05:00'))
    .toEqual({ name: 'diciembre', firstDay: '2026-12-01', lastDay: '2026-12-31', daysLeft: 16 }))
  it('último día, aunque en UTC ya sea el mes siguiente', () => {
    const m = at('2027-01-01T03:00:00Z') // 31 de diciembre, 22:00 en Bogotá
    expect([m.name, m.lastDay, m.daysLeft]).toEqual(['diciembre', '2026-12-31', 0])
  })
  it('primer día del mes justo pasada la medianoche', () => expect(at('2027-02-01T05:00:00Z').daysLeft).toBe(27))
  it('febrero bisiesto', () => expect(at('2028-02-28T12:00:00-05:00').daysLeft).toBe(1))
  it('texto', () => expect([0, 1, 16].map(daysLeftLabel)).toEqual(['Último día', 'Falta 1 día', 'Faltan 16 días']))
})

describe('coverage (X de Y)', () => {
  const ext = [{ id: 'a', siteId: 'n' }, { id: 'b', siteId: 'n' }, { id: 'c', siteId: 's' }, { id: 'd', siteId: 'n', active: false }]
  const reports = [{ items: [{ extinguisherId: 'a' }, { extinguisherId: 'c' }, { extinguisherId: 'd' }] }, { items: [{ extinguisherId: 'a' }, { extinguisherId: 'borrado' }] }, {}]
  it('cuenta cada equipo activo una vez, solo de la sede', () => {
    expect(coverage(ext, reports, e => e.siteId === 'n')).toEqual({ done: 1, total: 2 })
    expect(coverage(ext, reports)).toEqual({ done: 2, total: 3 })
    expect(coverage([], reports)).toEqual({ done: 0, total: 0 })
  })
})

describe('pestañas del Inventario', () => {
  const now = new Date('2026-12-15T12:00:00Z')
  const tabs = (e) => ['ok', 'warning', 'expired'].filter(t => inTab(e, t, now))
  it('cada extintor cae en una sola', () => {
    expect(tabs({ expiryDate: '2026-12-01' })).toEqual(['expired'])
    expect(tabs({ expiryDate: '2027-01-01' })).toEqual(['warning'])
    expect(tabs({ expiryDate: '2027-02-01' })).toEqual(['warning'])
    expect(tabs({ expiryDate: '2028-01-01' })).toEqual(['ok'])
    expect(tabs({})).toEqual(['ok'])
  })
})
