import { describe, it, expect } from 'vitest'
import { toOptionState, fromOptionState, zoneModel, zoneValue } from './otherOption'
const OPTIONS = ['CO2', 'Agua', 'Otro']

describe('otherOption', () => {
  it('valor de la lista -> selección directa', () => {
    expect(toOptionState('CO2', OPTIONS)).toEqual({ choice: 'CO2', custom: '' })
  })
  it('valor libre -> "Otro" con texto precargado', () => {
    expect(toOptionState('Halón 1301', OPTIONS)).toEqual({ choice: 'Otro', custom: 'Halón 1301' })
  })
  it('ida y vuelta no altera el valor guardado', () => {
    for (const v of ['CO2', 'Halón 1301', 'Otro', '']) {
      expect(fromOptionState(toOptionState(v, OPTIONS))).toBe(v)
    }
  })
  it('"Otro" sin texto guarda "Otro"', () => {
    expect(fromOptionState({ choice: 'Otro', custom: '  ' })).toBe('Otro')
  })

  it('zonas: sede sin zonas -> solo texto libre', () => {
    const m = zoneModel([], 'Bodega norte')
    expect(m.freeOnly).toBe(true)
    expect(zoneValue(m, { custom: 'Patio' })).toBe('Patio')
  })
  it('zonas: valor de la sede, "Otro" y valor antiguo', () => {
    const zones = ['Recepción', 'Bodega']
    expect(zoneModel(zones, 'Bodega')).toMatchObject({ choice: 'Bodega', custom: '' })
    expect(zoneModel(zones, 'Torre de Control')).toMatchObject({ choice: 'Otro', custom: 'Torre de Control' })
    const m = zoneModel(zones, '')
    expect(zoneValue(m, { choice: 'Otro' })).toBe('Otro')
    expect(zoneValue({ ...m, choice: 'Otro' }, { custom: 'Patio' })).toBe('Patio')
  })
})
