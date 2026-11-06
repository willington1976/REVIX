import { describe, it, expect } from 'vitest'
import { resolveSignatureLabels, DEFAULT_SIGNATURE_LABELS } from './signatureLabels'

describe('resolveSignatureLabels', () => {
  it('sin configurar usa los valores neutros', () => {
    expect(resolveSignatureLabels(undefined)).toEqual(DEFAULT_SIGNATURE_LABELS)
    expect(resolveSignatureLabels({ inspector: '  ' })).toEqual(DEFAULT_SIGNATURE_LABELS)
  })
  it('respeta lo configurado y completa el resto', () => {
    const r = resolveSignatureLabels({ inspector: 'Bombero Inspector' })
    expect(r.inspector).toBe('Bombero Inspector')
    expect(r.supervisor).toBe('Supervisor')
  })
})
