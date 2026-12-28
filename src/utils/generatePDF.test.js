import { describe, it, expect } from 'vitest'
import { generateInspectionPDF } from './generatePDF'
import { dateKey } from './dates'

const item = { serial: 'EXT-1', zone: 'Bodega', exactLocation: 'Puerta 2', type: 'CO2', capacity: '5 kg',
  checks: { pressure: true, pasador: true, seal: true, paint: true, handle: true, hose: true, nozzle: true, cylinder: true, signage: false },
  novedad: 'Señal caída', result: 'novedad', lastHydroTest: '2024-03-15' }
const insp = { orgName: 'X', inspectorName: 'Ana', date: '2026-11-05' }
const text = (pdf) => pdf.output()

describe('generateInspectionPDF', () => {
  it('genera el PDF en carta horizontal', () => {
    const pdf = generateInspectionPDF(insp, [item])
    expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
    expect(pdf.internal.pageSize.getWidth()).toBeGreaterThan(pdf.internal.pageSize.getHeight())
  })
  it('no se rompe con informes antiguos (airportName / airportCode)', () => {
    const pdf = generateInspectionPDF({ airportCode: 'EYP', airportName: 'El Yopal', inspectorName: 'Ana', date: '2026-01-01' }, [item])
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(1)
  })
  it('con control documental muestra clave, versión y fecha de aprobación', () => {
    const t = text(generateInspectionPDF(insp, [item], [], { formCode: 'MSER 5.0-12-006', formVersion: '04', formApprovalDate: '29/11/2022' }))
    expect(t).toContain('Clave: MSER 5.0-12-006')
    expect(t).toContain('29/11/2022')
  })
  it('sin control documental deja la fila con línea en blanco', () => {
    const t = text(generateInspectionPDF(insp, [item]))
    expect(t).toContain('Clave: ________')
    expect(t).toContain('________')
  })
  it('no agrega datos que el formato no tiene', () => {
    const t = text(generateInspectionPDF({ ...insp, orgNit: '900', siteName: 'Sede Norte' }, [item]))
    for (const s of ['NIT', 'Sede Norte', 'Hora inicio', 'REVIX']) expect(t).not.toContain(s)
  })
  it('cargos por defecto del formato original', () => {
    const t = text(generateInspectionPDF(insp, [item]))
    for (const s of ['Bombero Inspector', 'Oficial de Servicio', 'FIRMA BOMBERO QUE']) expect(t).toContain(s)
  })
  it('cargos personalizados reemplazan a los del formato', () => {
    const t = text(generateInspectionPDF(insp, [item], [], { signatureLabels: { inspector: 'Brigadista', responsable: 'Coordinador SST', supervisor: 'Jefe de brigada' } }))
    for (const s of ['Brigadista', 'Coordinador SST', 'Jefe de brigada']) expect(t).toContain(s)
    expect(t).not.toContain('Bombero Inspector')
  })
  it('fechas en dd/mm/aaaa', () => {
    const t = text(generateInspectionPDF(insp, [item]))
    expect(t).toContain('05/11/2026')
    expect(t).toContain('15/03/2024')
  })
  it('un informe de las 7:30 p. m. del 31 de diciembre en Colombia imprime 31/12/2026', () => {
    const date = dateKey(new Date('2027-01-01T00:30:00Z'))
    const t = text(generateInspectionPDF({ ...insp, date }, [item]))
    expect(t).toContain('31/12/2026')
    expect(t).not.toContain('01/01/2027')
  })
  it('con logo propio y logo inválido no lanza', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    expect(generateInspectionPDF(insp, [item], [], { logo: { dataUrl: png, width: 1, height: 1 } }).getNumberOfPages()).toBe(1)
    expect(generateInspectionPDF(insp, [item], [], { logo: { dataUrl: 'data:image/webp;base64,AAAA', width: 10, height: 10 } }).getNumberOfPages()).toBe(1)
  })
  it('15 extintores ocupan varias páginas con "Página: X de Y"', () => {
    const pdf = generateInspectionPDF(insp, Array.from({ length: 15 }, () => item))
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(2)
    expect(text(pdf)).toContain('Página:')
  })
  it('firmantes con mayúscula inicial; segundo inspector con raya, oficial y líder', () => {
    const t = text(generateInspectionPDF({ ...insp, inspectorName: 'willington peña montenegro',
      printed: { signers: { inspector: 'willington peña montenegro', second: 'ana ruiz', officer: 'carla núñez', leader: 'luis mora' } } }, [item]))
    for (const s of ['Willington Peña Montenegro \x96 Ana Ruiz', 'Carla Núñez', 'Luis Mora']) expect(t).toContain(s)
    expect(t).not.toContain('willington')
  })
  it('el nombre del aeropuerto y el código OACI no se imprimen: el formato no tiene ese campo', () => {
    const t = text(generateInspectionPDF({ ...insp, printed: { orgName: 'El Alcaraván', icaoCode: 'SKYP' } }, [item]))
    expect(t).not.toContain('SKYP')
    expect(t).not.toContain('Alcarav')
  })
})
