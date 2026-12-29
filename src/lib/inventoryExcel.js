// Plantilla de Excel del inventario: generarla y leerla. exceljs es pesado: se carga solo aquí y al usarlo.
// La validación de los datos es del servidor (functions/importInventory.js); esto solo los pasa a texto.
import { AGENTS, HOMOLOGATION, HYDRO, MAX_HYDRO_YEARS, UNITS, findAgent } from '../utils/catalog'
import { matchKey } from '../utils/normalize'
import { parseCapacity } from '../utils/capacityRules'

export const TEMPLATE_VERSION = 'REVIX-INV-3'
export const MAX_BYTES = 2 * 1024 * 1024
export const MAX_ROWS = 1000
const SHEET = 'Extintores'
const HIDDEN = '_revix' // versión (A1) y valores de las listas
const EXAMPLE = 'EJEMPLO-BORRAR'

export const COLUMNS = [
  { key: 'sede', header: 'Sede', required: true, width: 22, help: 'Nombre de una sede que ya exista. No se crean sedes.' },
  { key: 'zone', header: 'Zona', required: true, width: 22, help: 'Elige una de la lista o escribe una nueva (se agrega a la sede).' },
  { key: 'exactLocation', header: 'Ubicación exacta', required: true, width: 34, help: 'Dónde está. Ejemplo: Frente a puerta 3, columna izquierda.' },
  { key: 'serial', header: 'Serial', required: true, width: 18, help: 'No puede repetirse ni existir ya en el inventario.' },
  { key: 'placa', header: 'Placa', width: 18, help: 'Placa de inventario. Si la escribes, tampoco puede repetirse.' },
  { key: 'type', header: 'Tipo', required: true, width: 28, help: 'Elige de la lista.' },
  { key: 'capacity', header: 'Capacidad', required: true, width: 12, help: 'Solo el número. Ejemplo: 10 o 4,5 (en gramos, entero: 2500). La lista sugiere las habituales del tipo; puedes escribir otra.' },
  { key: 'capacityUnit', header: 'Unidad', width: 10, help: 'lb, kg, g, L o gal. Vacío: kg.' },
  { key: 'expiryDate', header: 'Próxima recarga (vence)', width: 26, date: true, help: 'La fecha FUTURA en que vence la carga actual (dd/mm/aaaa). Debe ser posterior a "Última recarga".' },
  { key: 'lastRecharge', header: 'Última recarga', width: 18, date: true, help: 'La fecha PASADA en que se recargó por última vez (dd/mm/aaaa). No puede ser posterior a hoy.' },
  { key: 'lastHydroTest', header: 'Último test hidrostático', width: 24, date: true, help: 'dd/mm/aaaa. No puede ser posterior a hoy.' },
  { key: 'hydroIntervalYears', header: 'Intervalo hidrostático (años)', width: 28, help: `5 años, 12 años, No aplica u otro número de años (1 a ${MAX_HYDRO_YEARS}). Vacío: según el tipo; obligatorio para PQS y Purple-K.` },
  { key: 'homolograma', header: 'Homologación', width: 18, help: 'Elige de la lista. Puede quedar vacío.' },
]
export const headerOf = (key) => COLUMNS.find(c => c.key === key)?.header ?? key

const loadExcel = async () => { const m = await import('exceljs'); return m.default ?? m }
const letter = (n) => String.fromCharCode(64 + n)

// sites: sedes activas de la organización. La columna Sede solo aparece si hay varias.
export async function buildTemplate(sites) {
  const ExcelJS = await loadExcel()
  const wb = new ExcelJS.Workbook()
  const columns = COLUMNS.filter(c => c.key !== 'sede' || sites.length > 1)

  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = columns.map(c => ({ header: c.required ? `${c.header} *` : c.header, width: c.width }))
  ws.getRow(1).font = { bold: true }

  const hidden = wb.addWorksheet(HIDDEN, { state: 'veryHidden' })
  hidden.getCell('A1').value = TEMPLATE_VERSION
  const zones = [...new Set(sites.flatMap(s => s.zones || []))]
  const lists = {
    sede: sites.map(s => s.name || ''), zone: zones, type: AGENTS.map(a => a.excel), capacityUnit: UNITS.map(u => u.excel),
    hydroIntervalYears: HYDRO.filter(h => h.code !== 'otro').map(h => h.excel), homolograma: HOMOLOGATION.map(h => h.excel),
  }
  const validations = {}
  Object.entries(lists).forEach(([key, values], i) => {
    const col = letter(i + 2)
    values.forEach((v, row) => { hidden.getCell(`${col}${row + 1}`).value = v })
    if (!values.length) return
    const warnOnly = ['sede', 'zone', 'hydroIntervalYears'].includes(key) // el intervalo admite otro número
    validations[key] = {
      type: 'list', allowBlank: true, formulae: [`${HIDDEN}!$${col}$1:$${col}$${values.length}`],
      showErrorMessage: true, errorStyle: warnOnly ? 'warning' : 'stop', errorTitle: 'Valor fuera de la lista',
      error: warnOnly ? 'No está en la lista. Acepta solo si es correcto.' : 'Elige un valor de la lista.',
    }
  })

  // Capacidades sugeridas, una fila por agente en el mismo orden de la lista de tipos: la lista de
  // Capacidad depende del tipo de su fila. Sin sugerencias (o sin tipo) la celda se valida contra sí misma.
  const FIRST = 'I', COUNT = 'H' // columnas libres de la hoja oculta
  AGENTS.forEach((a, row) => {
    const line = hidden.getRow(row + 1)
    line.getCell(COUNT).value = a.capacities.length
    a.capacities.forEach((c, i) => { line.getCell(9 + i).value = c })
  })
  const at = (key) => `$${letter(columns.findIndex(c => c.key === key) + 1)}`
  const types = `${HIDDEN}!$${letter(Object.keys(lists).indexOf('type') + 2)}$1:$${letter(Object.keys(lists).indexOf('type') + 2)}$${AGENTS.length}`
  const capacityList = (row) => {
    const type = `${at('type')}${row}`, found = `MATCH(${type},${types},0)`
    return {
      type: 'list', allowBlank: true, showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Capacidad poco común',
      error: 'No está entre las habituales de este tipo. Acepta si es correcta.',
      formulae: [`IF(COUNTIFS(${types},${type},${HIDDEN}!$${COUNT}$1:$${COUNT}$${AGENTS.length},">0"),OFFSET(${HIDDEN}!$${FIRST}$1,${found}-1,0,1,INDEX(${HIDDEN}!$${COUNT}:$${COUNT},${found})),${at('capacity')}${row})`],
    }
  }

  const example = {
    sede: sites[0]?.name, zone: zones[0] ?? 'Bodega', exactLocation: 'Fila de ejemplo: bórrala', serial: EXAMPLE, placa: '',
    type: findAgent('co2').excel, capacity: 10, capacityUnit: 'lb', expiryDate: new Date(Date.UTC(2027, 5, 30)), homolograma: 'Vigente', hydroIntervalYears: '5 años',
  }
  for (let row = 2; row <= MAX_ROWS + 1; row++) {
    columns.forEach((c, i) => {
      const cell = ws.getCell(row, i + 1)
      cell.protection = { locked: false }
      cell.numFmt = c.date ? 'dd/mm/yyyy' : ['serial', 'placa'].includes(c.key) ? '@' : 'General'
      if (validations[c.key]) cell.dataValidation = validations[c.key]
      if (c.key === 'capacity') cell.dataValidation = capacityList(row)
      if (row === 2) { cell.value = example[c.key] ?? null; cell.font = { italic: true, color: { argb: 'FF777777' } } }
    })
  }
  await ws.protect('', { formatColumns: true, formatRows: true }) // encabezados bloqueados

  const help = wb.addWorksheet('Instrucciones')
  help.columns = [{ header: 'Columna', width: 30 }, { header: '¿Obligatoria?', width: 16 }, { header: 'Qué va', width: 80 }]
  help.getRow(1).font = { bold: true }
  columns.forEach(c => help.addRow([c.header, c.required ? 'Sí' : 'No', c.help]))
  help.addRow([])
  help.addRow([`Borra la fila de ejemplo (${EXAMPLE}). Máximo ${MAX_ROWS} filas y 2 MB. Las fórmulas se ignoran: escribe valores.`])

  return wb.xlsx.writeBuffer()
}

export class TemplateError extends Error {
  constructor(message, outdated = false) { super(message); this.outdated = outdated }
}

function cellText(value) {
  if (value == null) return ''
  // exceljs entrega las fechas como medianoche UTC del día escrito: se toman tal cual, sin zona.
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
  if (value.richText) return value.richText.map(t => t.text).join('').trim()
  if (value.text !== undefined) return cellText(value.text) // enlace (correo, URL)
  return typeof value === 'object' ? '' : String(value).trim()
}

// -> { rows: [{ row, ...campos en texto }], formulas: [{ row, column }] }
export async function readInventory(file) {
  if (!/\.xlsx$/i.test(file.name)) throw new TemplateError('Solo se aceptan archivos .xlsx')
  if (file.size > MAX_BYTES) throw new TemplateError('El archivo pesa más de 2 MB')
  const ExcelJS = await loadExcel()
  const wb = new ExcelJS.Workbook()
  try { await wb.xlsx.load(await file.arrayBuffer()) }
  catch { throw new TemplateError('No se pudo leer el archivo: no es un .xlsx válido') }

  const ws = wb.getWorksheet(SHEET)
  if (!ws || wb.getWorksheet(HIDDEN)?.getCell('A1').value !== TEMPLATE_VERSION) throw new TemplateError('Usa la plantilla actual', true)

  const columns = []
  ws.getRow(1).eachCell((cell, i) => {
    const found = COLUMNS.find(c => matchKey(c.header) === matchKey(cellText(cell.value).replace('*', '')))
    if (found) columns.push([i, found])
  })
  if (columns.length < COLUMNS.length - 1) throw new TemplateError('Usa la plantilla actual', true)

  const rows = [], formulas = []
  ws.eachRow((line, row) => {
    if (row === 1) return
    const data = { row }
    for (const [i, column] of columns) {
      const { value } = line.getCell(i)
      // Nunca se usa el resultado guardado de una fórmula.
      if (value?.formula !== undefined || value?.sharedFormula !== undefined) { formulas.push({ row, column: column.header }); continue }
      // Un número de Excel ya está interpretado: su decimal va con coma para no leerlo como miles.
      const text = column.key === 'capacity' && typeof value === 'number' ? String(value).replace('.', ',') : cellText(value)
      if (text) data[column.key] = text
    }
    if (Object.keys(data).length === 1 || matchKey(data.serial) === matchKey(EXAMPLE)) return
    if (data.capacity) data.capacity = parseCapacity(data.capacity, data.capacityUnit).value ?? data.capacity // con error: lo reporta la function
    rows.push(data)
    if (rows.length > MAX_ROWS) throw new TemplateError(`El archivo tiene más de ${MAX_ROWS} filas`)
  })
  return { rows, formulas }
}
