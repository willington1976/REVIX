import { describe, it, expect, vi, afterEach } from 'vitest'
import { APP_TIMEZONE, addYears, dateKey, formatDate, monthKey, timeLabel, todayKey } from './dates'
import { monthInfo } from './month'

describe('formatDate', () => {
  it('convierte YYYY-MM-DD a dd/mm/aaaa', () => expect(formatDate('2026-11-07')).toBe('07/11/2026'))
  it('ignora la hora si viene ISO completo', () => expect(formatDate('2026-01-05T10:00:00Z')).toBe('05/01/2026'))
  it('vacío o nulo devuelve cadena vacía', () => { expect(formatDate('')).toBe(''); expect(formatDate(null)).toBe('') })
  it('un valor que no es fecha se devuelve igual', () => expect(formatDate('--')).toBe('--'))
})

// Instantes en hora de Colombia (UTC-5): en UTC ya son el día o el año siguiente.
const NOCHEVIEJA = new Date('2026-12-31T19:30:00-05:00')
const TARDE_28 = new Date('2026-12-28T23:50:00-05:00')

describe('días y meses en hora de Colombia', () => {
  afterEach(() => vi.useRealTimers())
  it('31 de diciembre a las 7:30 p. m. queda en diciembre', () => {
    expect(NOCHEVIEJA.toISOString().slice(0, 10)).toBe('2027-01-01') // lo que se guardaba antes
    expect([APP_TIMEZONE, dateKey(NOCHEVIEJA), monthKey(NOCHEVIEJA)]).toEqual(['America/Bogota', '2026-12-31', '2026-12'])
    expect(monthInfo(NOCHEVIEJA)).toMatchObject({ name: 'diciembre', daysLeft: 0 })
    expect(formatDate(NOCHEVIEJA)).toBe('31/12/2026')
    expect(timeLabel(NOCHEVIEJA)).toContain('07:30')
  })
  it('28 de diciembre a las 11:50 p. m. queda en el 28', () => {
    vi.useFakeTimers({ now: TARDE_28 })
    expect(todayKey()).toBe('2026-12-28')
    expect(monthInfo().daysLeft).toBe(3)
  })
  it('addYears no depende de la zona', () => {
    expect(addYears('2021-12-31', 5)).toBe('2026-12-31')
    expect(addYears('no-es-fecha', 5)).toBeNull()
  })
})
