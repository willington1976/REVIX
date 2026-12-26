import { describe, it, expect } from 'vitest'
import { resolveSignatureLabels, DEFAULT_SIGNATURE_LABELS, validateSignatureLabels, normalizeSignatureText } from './signatureLabels'

describe('resolveSignatureLabels', () => {
  it('sin configurar usa los textos exactos del formato', () => {
    expect(resolveSignatureLabels(undefined)).toEqual(DEFAULT_SIGNATURE_LABELS)
    expect(resolveSignatureLabels({ inspector: '  ' })).toEqual(DEFAULT_SIGNATURE_LABELS)
    expect(DEFAULT_SIGNATURE_LABELS).toEqual({
      inspector: 'Bombero Inspector', responsable: 'Oficial de Servicio',
      supervisor: 'Líder de Estación', column: 'FIRMA BOMBERO QUE EFECTUÓ LA REVISIÓN',
    })
  })
  it('respeta lo configurado y completa el resto', () => {
    const r = resolveSignatureLabels({ inspector: 'Brigadista' })
    expect(r.inspector).toBe('Brigadista')
    expect(r.supervisor).toBe('Líder de Estación')
  })
  it('corrige la ortografía de las etiquetas sembradas por la migración', () => {
    const r = resolveSignatureLabels({ supervisor: 'Lider de Estacion', column: 'FIRMA BOMBERO\nQUE EFECTUO\nLA REVISION' })
    expect(r.supervisor).toBe('Líder de Estación')
    expect(r.column).toBe('FIRMA BOMBERO QUE EFECTUÓ LA REVISIÓN')
  })
  it('une los saltos de línea de textos libres', () => {
    expect(normalizeSignatureText('A\nB   C')).toBe('A B C')
  })
})

describe('validateSignatureLabels', () => {
  it('acepta vacíos y textos dentro del límite', () => {
    expect(validateSignatureLabels({ inspector: '', column: 'x'.repeat(50) })).toEqual({})
  })
  it('rechaza cargos > 40 y columna > 50', () => {
    const e = validateSignatureLabels({ inspector: 'x'.repeat(41), column: 'x'.repeat(51), supervisor: 'x'.repeat(40) })
    expect(Object.keys(e).sort()).toEqual(['column', 'inspector'])
  })
})
