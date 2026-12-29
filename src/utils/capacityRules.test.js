import { describe, it, expect } from 'vitest'
import { parseCapacity } from './capacityRules'
import { AGENTS, UNITS } from './catalog'

describe('número de capacidad', () => {
  it.each([['2.500', 'g', '2500'], ['2500', 'g', '2500'], ['2 500', 'g', '2500'], ['2,5', 'lb', '2.5'], ['2.5', 'lb', '2.5'], ['10', '', '10']])(
    '%s %s -> %s', (text, unit, value) => expect(parseCapacity(text, unit)).toEqual({ value }))
  it.each([['2,5', 'g'], ['2.5', 'g'], ['2,500', 'g'], ['0', 'kg'], ['1.000,5', 'kg'], ['x', 'lb'], ['', 'g']])(
    '%s %s -> error', (text, unit) => expect(parseCapacity(text, unit).error).toBeTruthy())
  it('las sugerencias del catálogo se leen como el mismo número', () => {
    for (const a of AGENTS) for (const c of a.capacities) expect(parseCapacity(String(c), a.unit)).toEqual({ value: String(c) })
    expect(UNITS.map(u => u.code)).toContain('g')
  })
})
