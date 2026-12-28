import { describe, it, expect } from 'vitest'
import { signerName, titleName } from './signers'

describe('firmantes', () => {
  it('mayúscula inicial en cada palabra, con tildes y ñ', () => {
    expect(titleName('  willington   peña montenegro ')).toBe('Willington Peña Montenegro')
    expect(titleName('ÁNGELA MARÍA ÑUNGO-O\'BRIEN')).toBe('Ángela María Ñungo-O\'Brien')
    expect(titleName('óscar ibáñez')).toBe('Óscar Ibáñez')
    expect(titleName(undefined)).toBe('')
  })
  it('partículas en minúscula salvo al inicio', () => {
    expect(titleName('ANA DE LA CRUZ')).toBe('Ana de la Cruz')
    expect(titleName('pérez Y gómez')).toBe('Pérez y Gómez')
    expect(titleName('juan del río de los santos e hijas de las casas')).toBe('Juan del Río de los Santos e Hijas de las Casas')
    expect(titleName('de la hoz')).toBe('De la Hoz')
    expect(titleName('delia e. lara')).toBe('Delia E. Lara')
  })
  it('lista, "Otro" escrito o vacío', () => {
    expect(signerName({ choice: 'Ana Ruiz', custom: 'x' })).toBe('Ana Ruiz')
    expect(signerName({ choice: 'Otro', custom: ' Juan ' })).toBe('Juan')
    expect(signerName({ choice: 'Otro', custom: '' })).toBe('')
    expect(signerName(undefined)).toBe('')
  })
})

it('el nombre escrito a mano se normaliza; el de la lista se respeta', () => {
  expect(signerName({ choice: 'Otro', custom: '  ana   DE LA cruz ' })).toBe('Ana de la Cruz')
  expect(signerName({ choice: 'McDonald Ruiz', custom: '' })).toBe('McDonald Ruiz')
})
