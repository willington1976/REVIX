import { describe, it, expect } from 'vitest'
import { toOptionState, fromOptionState } from './otherOption'
import { EXTINGUISHER_TYPES } from './extinguisherTypes'

describe('otherOption', () => {
  it('valor de la lista -> selección directa', () => {
    expect(toOptionState('CO2', EXTINGUISHER_TYPES)).toEqual({ choice: 'CO2', custom: '' })
  })
  it('valor libre -> "Otro" con texto precargado', () => {
    expect(toOptionState('Halón 1301', EXTINGUISHER_TYPES)).toEqual({ choice: 'Otro', custom: 'Halón 1301' })
  })
  it('ida y vuelta no altera el valor guardado', () => {
    for (const v of ['CO2', 'Halón 1301', 'Otro', '']) {
      expect(fromOptionState(toOptionState(v, EXTINGUISHER_TYPES))).toBe(v)
    }
  })
  it('"Otro" sin texto guarda "Otro"', () => {
    expect(fromOptionState({ choice: 'Otro', custom: '  ' })).toBe('Otro')
  })
})
