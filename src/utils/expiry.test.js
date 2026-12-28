import { describe, it, expect } from 'vitest'
import { daysUntil, levelFor, hydroIntervalYears, hydroExpiryDate, worstStatus, alertChecks } from './expiry'
import { defaultHydroYears } from './extinguisherTypes'

const NOW = new Date('2026-06-01T12:00:00Z') // 1 de junio en Colombia

describe('levelFor (umbrales)', () => {
  it('clasifica en los límites exactos', () => {
    expect(levelFor(-1)).toBe('vencido')
    expect(levelFor(0)).toBe('critico')
    expect(levelFor(30)).toBe('critico')
    expect(levelFor(31)).toBe('advertencia')
    expect(levelFor(60)).toBe('advertencia')
    expect(levelFor(61)).toBe('ok')
    expect(levelFor(null)).toBe('none')
  })
})

describe('daysUntil', () => {
  it('cuenta días y maneja fechas vacías o inválidas', () => {
    expect(daysUntil('2026-06-11', NOW)).toBe(10)
    expect(daysUntil('2026-05-30', NOW)).toBe(-2)
    expect(daysUntil('', NOW)).toBeNull()
    expect(daysUntil('no-es-fecha', NOW)).toBeNull()
  })
})

describe('intervalo hidrostático', () => {
  it('por tipo: PQS, Halotron y Clase D = 12; el resto = 5', () => {
    expect(defaultHydroYears('PQS (Polvo Químico Seco)')).toBe(12)
    expect(defaultHydroYears('Halotron')).toBe(12)
    expect(defaultHydroYears('Clase D')).toBe(12)
    for (const t of ['CO2', 'Agua', 'Espuma AFFF', 'Otro', 'Halón 1301', undefined]) {
      expect(defaultHydroYears(t)).toBe(5)
    }
  })
  it('hydroIntervalYears prioriza el valor del extintor', () => {
    expect(hydroIntervalYears({ type: 'Halotron', hydroIntervalYears: 5 })).toBe(5)
    expect(hydroIntervalYears({ type: 'Halotron' })).toBe(12)
    expect(hydroIntervalYears({ type: 'CO2', hydroIntervalYears: '' })).toBe(5)
  })
  it('hydroExpiryDate suma el intervalo correcto', () => {
    expect(hydroExpiryDate({ type: 'CO2', lastHydroTest: '2021-06-15' })).toBe('2026-06-15')
    expect(hydroExpiryDate({ type: 'Clase D', lastHydroTest: '2021-06-15' })).toBe('2033-06-15')
    expect(hydroExpiryDate({ type: 'CO2' })).toBeNull()
  })
})

describe('estado del extintor', () => {
  it('worstStatus elige el control más urgente', () => {
    const ext = { type: 'CO2', expiryDate: '2027-01-01', lastHydroTest: '2021-06-10' }
    const w = worstStatus(ext, NOW)
    expect(w.kind).toBe('hydro')
    expect(w.level).toBe('critico')
    expect(worstStatus({}, NOW).level).toBe('none')
  })
  it('alertChecks omite lo que está al día', () => {
    expect(alertChecks({ type: 'CO2', expiryDate: '2030-01-01' }, NOW)).toHaveLength(0)
    expect(alertChecks({ type: 'CO2', expiryDate: '2026-05-01' }, NOW)[0].level).toBe('vencido')
  })
})
