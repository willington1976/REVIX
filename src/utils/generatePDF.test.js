import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { AGENTS } from './catalog'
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
  it('imprime el texto `pdf` de la homologación y la unidad guardada', () => {
    const t = text(generateInspectionPDF(insp, [{ ...item, homolograma: 'no_aplica', capacity: '9000 g' }, { ...item, homolograma: 'vencida', capacity: '2.5 gal' }]))
    for (const s of ['(N/A)', '(VENCIDO)', '(9000 g)', '(2.5 gal)']) expect(t).toContain(s)
    expect(t).not.toContain('no_aplica')
  })
  it('un informe anterior al catálogo sigue imprimiendo lo que guardó', () => {
    const t = text(generateInspectionPDF(insp, [{ ...item, type: 'PQS (Polvo Químico Seco)', homolograma: 'vencido' }, { ...item, homolograma: 'sin_homolograma' }]))
    expect(t).toContain('(VENCIDO)')
    expect(t).not.toContain('SIN HOLOGRAMA')
  })
  it('el agente marca la misma casilla con código o con el texto viejo; nunca imprime su nombre', () => {
    // x (en puntos) de la "X" de cada casilla del formato.
    const column = (type, printed = { rev: 2 }) => {
      const t = text(generateInspectionPDF({ ...insp, printed }, [{ ...item, type }]))
      return /([\d.]+) [\d.]+ Td\n\(X\) Tj/.exec(t)[1]
    }
    const boxes = { pqs: column('PQS (Polvo Químico Seco)'), co2: column('CO2'), agua: column('Agua'), sol: column('Halotron'), otro: column('Clase D') }
    expect(new Set(Object.values(boxes)).size).toBe(5)
    for (const a of AGENTS) expect([a.code, column(a.code)]).toEqual([a.code, boxes[a.column]])
    for (const type of ['afff', 'Espuma AFFF', 'Espuma']) expect([type, column(type)]).toEqual([type, boxes.otro]) // AFFF marca OTRO
    expect(column('halotron')).toBe(boxes.sol)
    // Un informe ya emitido (sin printed.rev) no cambia: AFFF siguió en SOLKAFLAM.
    for (const printed of [null, { orgName: 'X' }]) expect(column('Espuma AFFF', printed)).toBe(boxes.sol)
    expect(column('Halón 1301')).toBe(boxes.otro)
  })
  it('la estructura es la de las muestras de referencia: mismo encabezado y mismas columnas', () => {
    // Rectángulos [x, y, ancho, alto] de la primera página.
    const rects = (t) => [...t.slice(0, t.indexOf('endstream')).matchAll(/^(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re$/gm)]
      .map(m => m.slice(1).map(n => Number(n).toFixed(2)))
    const sample = rects(readFileSync('docs/formatos/muestras/1-plantilla-segundo-y-oficial.pdf', 'latin1'))
    const now = rects(text(generateInspectionPDF(insp, AGENTS.map(a => ({ ...item, type: a.code, capacity: '9000 g' })))))
    const header = (list) => list.filter(r => Number(r[1]) > 350).map(String)
    const columns = (list) => [...new Set(list.map(r => `${r[0]}/${r[2]}`))].sort()
    expect(header(sample).length).toBeGreaterThan(20)
    expect(header(now)).toEqual(header(sample))
    expect(columns(now)).toEqual(columns(sample))
  })
  it('el nombre del aeropuerto y el código OACI no se imprimen: el formato no tiene ese campo', () => {
    const t = text(generateInspectionPDF({ ...insp, printed: { orgName: 'El Alcaraván', icaoCode: 'SKYP' } }, [item]))
    expect(t).not.toContain('SKYP')
    expect(t).not.toContain('Alcarav')
  })
})
