import { describe, it, expect } from 'vitest'
import { reportTitle } from './reportMeta'

describe('nombre del PDF descargado', () => {
  it('usa el nombre de la organización, no el id', () => {
    expect(reportTitle({ orgId: 'EYP', orgName: 'El Alcaraván', date: '2026-12-26' }).file).toBe('REVIX_Inspeccion_El Alcaraván_2026-12-26.pdf')
  })
  it('sin nombre (orgName = id) lo omite', () => {
    const { file, title } = reportTitle({ orgId: 'EYP', orgName: 'EYP', date: '2026-12-26' })
    expect(file + title).not.toContain('EYP')
  })
})
