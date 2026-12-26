import { describe, it, expect } from 'vitest'
import { formatDate } from './formatDate'

describe('formatDate', () => {
  it('convierte YYYY-MM-DD a dd/mm/aaaa', () => expect(formatDate('2026-11-07')).toBe('07/11/2026'))
  it('ignora la hora si viene ISO completo', () => expect(formatDate('2026-01-05T10:00:00Z')).toBe('05/01/2026'))
  it('vacío o nulo devuelve cadena vacía', () => { expect(formatDate('')).toBe(''); expect(formatDate(null)).toBe('') })
  it('un valor que no es fecha se devuelve igual', () => expect(formatDate('--')).toBe('--'))
})
