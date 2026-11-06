import { describe, it, expect } from 'vitest'
import { generateInspectionPDF } from './generatePDF'

const item = { serial: 'EXT-1', zone: 'Bodega', exactLocation: 'Puerta 2', type: 'CO2', capacity: '5 kg',
  checks: { pressure: true, pasador: true, seal: true, paint: true, handle: true, hose: true, nozzle: true, cylinder: true, signage: false },
  novedad: 'Señal caída', result: 'novedad' }

describe('generateInspectionPDF', () => {
  it('genera el PDF con informe nuevo (org, NIT y sede)', () => {
    const pdf = generateInspectionPDF(
      { orgName: 'Colegio San José', orgNit: '900.123.456-7', siteName: 'Sede Norte', inspectorName: 'Ana', date: '2026-11-05' },
      [item])
    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
  })
  it('no se rompe con informes antiguos (airportName / airportCode)', () => {
    const pdf = generateInspectionPDF({ airportCode: 'EYP', airportName: 'El Yopal', inspectorName: 'Ana', date: '2026-01-01' }, [item])
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
  it('con branding: logo propio y franja institucional', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const pdf = generateInspectionPDF({ orgName: 'X', inspectorName: 'Ana', date: '2026-11-05' }, [item], [],
      { logo: { dataUrl: png, width: 1, height: 1 }, formCode: 'MSER 5.0-12-006', formVersion: '04', formApprovalDate: '29/11/2022' })
    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
  })
  it('logo inválido cae al logo REVIX sin lanzar', () => {
    const pdf = generateInspectionPDF({ orgName: 'X', inspectorName: 'Ana', date: '2026-11-05' }, [item], [],
      { logo: { dataUrl: 'data:image/webp;base64,AAAA', width: 10, height: 10 } })
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
  it('etiquetas de firma configurables', () => {
    const pdf = generateInspectionPDF({ orgName: 'X', inspectorName: 'Ana', date: '2026-11-05' }, [item], [],
      { signatureLabels: { inspector: 'Bombero Inspector', column: 'FIRMA BOMBERO' + String.fromCharCode(10) + 'X' } })
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
})
