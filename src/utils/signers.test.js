import { describe, it, expect } from 'vitest'
import { signerName, titleName } from './signers'

describe('firmantes', () => {
  it('mayúscula inicial en cada palabra, con tildes y ñ', () => {
    expect(titleName('  willington   peña montenegro ')).toBe('Willington Peña Montenegro')
    expect(titleName('ÁNGELA MARÍA ÑUNGO-O\'BRIEN')).toBe('Ángela María Ñungo-O\'Brien')
    expect(titleName('óscar ibáñez')).toBe('Óscar Ibáñez')
    expect(titleName(undefined)).toBe('')
  })
  it('lista, "Otro" escrito o vacío', () => {
    expect(signerName({ choice: 'Ana Ruiz', custom: 'x' })).toBe('Ana Ruiz')
    expect(signerName({ choice: 'Otro', custom: ' Juan ' })).toBe('Juan')
    expect(signerName({ choice: 'Otro', custom: '' })).toBe('')
    expect(signerName(undefined)).toBe('')
  })
})
