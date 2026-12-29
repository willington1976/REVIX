import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { buildTemplate, readInventory, headerOf, TEMPLATE_VERSION, MAX_BYTES } from './inventoryExcel'
import { AGENTS } from '../utils/catalog'

const SITES = [{ id: 'a', name: 'Torre', zones: ['Hangar'] }, { id: 'b', name: 'Terminal', zones: [] }]
const load = async (buffer) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); return wb }
const headers = (ws) => ws.getRow(1).values.slice(1).map(h => h.replace(' *', ''))
const file = (buffer, name = 'inv.xlsx') => new File([buffer], name)

// Plantilla llenada: cada fila es { clave: valor }.
async function filled(rows, edit) {
  const wb = await load(await buildTemplate(SITES))
  const ws = wb.getWorksheet('Extintores'), at = headers(ws)
  rows.forEach((row, i) => Object.entries(row).forEach(([k, v]) => { ws.getCell(i + 3, at.indexOf(headerOf(k)) + 1).value = v }))
  edit?.(wb)
  return file(await wb.xlsx.writeBuffer())
}

describe('plantilla', () => {
  it('trae hojas, versión oculta, encabezados bloqueados y listas', async () => {
    const wb = await load(await buildTemplate(SITES))
    expect(wb.worksheets.map(w => w.name)).toEqual(['Extintores', '_revix', 'Instrucciones'])
    const hidden = wb.getWorksheet('_revix')
    expect([hidden.state, hidden.getCell('A1').value]).toEqual(['veryHidden', TEMPLATE_VERSION])
    const ws = wb.getWorksheet('Extintores'), at = headers(ws)
    const cell = (key) => ws.getCell(3, at.indexOf(headerOf(key)) + 1)
    for (const key of ['type', 'capacityUnit', 'homolograma']) expect(cell(key).dataValidation).toMatchObject({ type: 'list', errorStyle: 'stop' })
    for (const key of ['sede', 'zone', 'hydroIntervalYears', 'capacity']) expect(cell(key).dataValidation).toMatchObject({ type: 'list', errorStyle: 'warning' })
    expect(cell('expiryDate').numFmt).toBe('dd/mm/yyyy')
    expect(cell('serial').protection.locked).toBe(false)
    expect(ws.sheetProtection.sheet).toBe(true)
    const types = []
    hidden.getColumn('D').eachCell(c => types.push(c.value))
    expect(types).toEqual(AGENTS.map(a => a.excel))
    // Capacidad: lista dependiente del tipo de su fila (Excel limita la fórmula a 255 caracteres).
    const [formula] = ws.getCell(1001, at.indexOf(headerOf('capacity')) + 1).dataValidation.formulae
    expect(formula).toContain('$F1001')
    expect(formula.length).toBeLessThanOrEqual(255)
    expect(hidden.getRow(AGENTS.findIndex(a => a.code === 'afff') + 1).values.slice(8)).toEqual([3, 6, 8, 9])
  })
  it('sin columna Sede con una sola sede', async () => {
    const wb = await load(await buildTemplate(SITES.slice(0, 1)))
    expect(headers(wb.getWorksheet('Extintores'))).not.toContain('Sede')
  })
})

describe('lectura', () => {
  it('pasa a texto, conserva el día de las fechas y salta el ejemplo', async () => {
    const { rows } = await readInventory(await filled([{ serial: 'A-1', capacity: 4.5, expiryDate: new Date(Date.UTC(2027, 0, 31)) }]))
    expect(rows).toEqual([{ row: 3, serial: 'A-1', capacity: '4.5', expiryDate: '2027-01-31' }])
  })
  it('lee la capacidad en formato colombiano; un decimal en gramos queda para que la function lo rechace', async () => {
    const cases = [['2.500', 'g'], ['2,5', 'lb'], [2.125, 'g'], [2500, 'g']]
    const { rows } = await readInventory(await filled(cases.map(([capacity, capacityUnit], i) => ({ serial: `A-${i}`, capacity, capacityUnit }))))
    expect(rows.map(r => r.capacity)).toEqual(['2500', '2.5', '2,125', '2500'])
  })
  it('ignora las fórmulas y lo avisa', async () => {
    const { rows, formulas } = await readInventory(await filled([{ serial: 'A-1', placa: { formula: 'A1', result: 'NO' } }]))
    expect(rows).toEqual([{ row: 3, serial: 'A-1' }])
    expect(formulas).toEqual([{ row: 3, column: 'Placa' }])
  })
  it('rechaza otra versión o sin versión', async () => {
    const old = await filled([{ serial: 'A' }], wb => { wb.getWorksheet('_revix').getCell('A1').value = 'REVIX-INV-2' })
    await expect(readInventory(old)).rejects.toMatchObject({ message: 'Usa la plantilla actual', outdated: true })
    const other = new ExcelJS.Workbook(); other.addWorksheet('Extintores').addRow(['Serial'])
    await expect(readInventory(file(await other.xlsx.writeBuffer()))).rejects.toThrow('Usa la plantilla actual')
  })
  it('rechaza otro formato, más de 2 MB y más de 1.000 filas', async () => {
    await expect(readInventory(file('a,b', 'a.csv'))).rejects.toThrow('.xlsx')
    await expect(readInventory(file(new Uint8Array(MAX_BYTES + 1)))).rejects.toThrow('2 MB')
    const many = Array.from({ length: 1001 }, (_, i) => ({ serial: `S${i}` }))
    await expect(readInventory(await filled(many))).rejects.toThrow('más de 1000 filas')
  }, 60_000)
})
