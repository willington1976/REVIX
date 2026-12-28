// El PDF de un informe sale de su copia guardada, aunque después cambien plantilla o líder.
import { describe, it, expect, vi } from 'vitest'
import { printedData } from '../utils/printed'

let template
vi.mock('firebase/firestore', () => ({ getDoc: vi.fn(async () => ({ exists: () => !!template, data: () => template })) }))
vi.mock('firebase/storage', () => ({}))
vi.mock('./paths', () => ({ templateDoc: (id) => id }))
vi.mock('../utils/branding', () => ({ loadOrgBranding: async (source) => source }))
const { formatSource, reportBranding } = await import('./templates')

const org = { name: 'El Alcaraván', templateId: 't1', icaoCode: 'SKYP', stationLeader: 'ana ruiz', formCode: 'propio' }

describe('copia guardada en el informe', () => {
  it('toma el formato de la plantilla y no cambia después', async () => {
    template = { formCode: 'MSER', formVersion: '04', logoUrl: 'https://x/1.png' }
    const printed = printedData({ source: await formatSource(org), org, orgName: org.name, siteName: 'Norte', inspector: 'beto' })
    expect(printed).toMatchObject({ formCode: 'MSER', logoUrl: 'https://x/1.png', icaoCode: 'SKYP', siteName: 'Norte',
      signers: { inspector: 'Beto', second: '', officer: '', leader: 'Ana Ruiz' } })
    template = { formCode: 'CAMBIADO' }
    expect(await reportBranding({ printed }, { ...org, stationLeader: 'Otra' })).toEqual(printed)
  })
  it('un informe sin copia usa los datos actuales', async () => {
    template = { formCode: 'ACTUAL' }
    expect(await reportBranding({}, org)).toEqual(template)
    expect(await reportBranding({}, { formCode: 'propio' })).toEqual({ formCode: 'propio' })
  })
  it('si falta la plantilla no se usa el encabezado propio', async () => {
    template = null
    await expect(formatSource(org)).rejects.toThrow('plantilla')
  })
})
