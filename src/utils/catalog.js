// CATÁLOGO ÚNICO: agentes, unidades, capacidades sugeridas, intervalo hidrostático y homologación.
// Se guarda `code` (nunca cambia). `label`: app · `pdf`: informe · `excel`: plantilla.
// Un valor nuevo se agrega SOLO aquí. Se copia a functions/shared/.
import { matchKey } from './normalize.js'

const entry = (code, label, pdf, excel, extra) => ({ code, label, pdf, excel, ...extra })

// `column`: casilla del formato oficial que se marca con "X" (el formato no imprime el nombre del agente).
// `aliases`: textos guardados antes del catálogo (además de code, label y excel).
// `hydro`: intervalo sugerido en años (null = hay que elegir). `unit` y `capacities`: solo sugerencias.
const agent = (code, label, pdf, excel, family, column, hydro, unit, capacities = [], aliases = []) =>
  entry(code, label, pdf, excel, { family, column, hydro, unit, capacities, aliases })

const PQS_CAPACITIES = [5, 10, 15, 20, 30, 50, 125, 150, 350]

export const AGENTS = [
  agent('pqs_abc', 'PQS ABC', 'ABC', 'PQS ABC', 'pqs', 'pqs', null, 'lb', PQS_CAPACITIES,
    ['PQS', 'PQS (Polvo Químico Seco)', 'Polvo Químico Seco', 'Polvo químico seco (PQS)', 'Polvo químico', 'Polvo seco']),
  agent('pqs_bc', 'PQS BC', 'BC', 'PQS BC', 'pqs', 'pqs', null, 'lb', PQS_CAPACITIES),
  agent('purple_k', 'Purple-K (BC)', 'PURPLE K', 'Purple-K', 'pqs', 'pqs', null, 'lb', [2.5, 5, 10, 20, 30, 125, 150, 350]),
  agent('co2', 'CO₂', 'CO2', 'CO2', 'co2', 'co2', 5, 'lb', [2.5, 5, 10, 15, 20, 50, 100]),
  agent('solkaflam', 'Solkaflam 123', 'SOLKAFLAM', 'Solkaflam 123', 'halogenado', 'sol', 12, 'g',
    [2500, 3000, 3700, 4000, 7000, 9000], ['Solkaflam', 'Solkaflan', 'Solkaflan 123']),
  agent('halotron', 'Halotron', 'HALOTRON', 'Halotron', 'halogenado', 'sol', 12, 'lb', [], ['Halotron I', 'Halotron 1']),
  agent('afff', 'AFFF', 'AFFF', 'AFFF', 'espuma', 'otro', 5, 'L', [6, 8, 9], ['Espuma AFFF', 'Espuma', 'Espuma (AFFF)']),
  agent('agua', 'Agua presurizada', 'AGUA', 'Agua presurizada', 'agua', 'agua', 5, 'L', [2, 3, 5, 6, 9], ['Agua', 'Agua a presión']),
  agent('agente_humectante', 'Agente humectante', 'HUMECTANTE', 'Agente humectante', 'agua', 'agua', 5, 'L'),
  agent('quimico_k', 'Químico húmedo clase K', 'K', 'Químico húmedo K', 'quimico_k', 'otro', 5, 'L', [], ['Clase K']),
  agent('polvo_d', 'Polvo especial clase D', 'D', 'Polvo clase D', 'polvo_d', 'otro', 12, 'lb', [], ['Clase D']),
  // `otro` no tiene sugerencia propia en la tabla: conserva los 5 años de siempre.
  agent('otro', 'Otro', 'OTRO', 'Otro', 'otro', 'otro', 5, null),
]
export const OTHER_AGENT = 'otro'

export const UNITS = ['lb', 'kg', 'g', 'L', 'gal'].map(u => entry(u, u, u, u))
const UNIT_ALIASES = { lb: ['lbs', 'libra', 'libras'], kg: ['kgs', 'kilo', 'kilos'], g: ['gr', 'grs', 'gramos'], L: ['lt', 'lts', 'litro', 'litros'], gal: ['galon', 'galones'] }

// Intervalo hidrostático: se guarda el número de años (1 a 30) o 'no_aplica'.
export const HYDRO = [
  entry(5, '5 años', '5 AÑOS', '5 años'),
  entry(12, '12 años', '12 AÑOS', '12 años'),
  entry('otro', 'Otro', 'OTRO', 'Otro'), // en el formulario pide el número; en el Excel se escribe el número
  entry('no_aplica', 'No aplica', 'N/A', 'No aplica'),
]
export const MAX_HYDRO_YEARS = 30

// `pdf` de vencida y sin_holograma: lo que el informe ya imprimía ("VENCIDO" y celda en blanco).
export const HOMOLOGATION = [
  entry('vigente', 'Vigente', 'VIGENTE', 'Vigente'),
  entry('vencida', 'Vencida', 'VENCIDO', 'Vencida', { aliases: ['Vencido'] }),
  entry('sin_holograma', 'Sin holograma', '', 'Sin holograma', { aliases: ['Sin homolograma', 'Sin homologograma', 'Sin homologación'] }),
  entry('no_aplica', 'No aplica', 'N/A', 'No aplica', { aliases: ['N/A'] }),
]

const key = (v) => matchKey(String(v ?? '').replace(/₂/g, '2')).replace(/[_()/]/g, '')

// Busca por code, label, excel o alias (valores viejos y nuevos). undefined si no lo reconoce.
function finder(list, aliasesOf = (e) => e.aliases || []) {
  const map = new Map()
  for (const e of list) for (const text of [e.code, e.label, e.excel, ...aliasesOf(e)]) map.set(key(text), e)
  return (value) => map.get(key(value))
}
export const findAgent = finder(AGENTS)
export const findUnit = finder(UNITS, (u) => UNIT_ALIASES[u.code])
export const findHomologation = finder(HOMOLOGATION)

// Lo que se muestra: el label, o el texto guardado tal cual si no está en el catálogo.
export const agentLabel = (v) => findAgent(v)?.label ?? v ?? ''
export const unitLabel = (v) => findUnit(v)?.label ?? v ?? ''
export const homologationLabel = (v) => findHomologation(v)?.label ?? v ?? ''
export const capacityLabel = (ext) => `${ext.capacity} ${unitLabel(ext.capacityUnit)}`
// Para buscar: label, pdf y excel ("abc" encuentra PQS ABC).
export const agentSearchTexts = (v) => {
  const a = findAgent(v)
  return a ? [a.label, a.pdf, a.excel] : [v]
}

// Selector de agente: { choice, custom } <-> valor guardado. "Otro" admite texto libre, que se guarda tal cual.
export function agentState(value) {
  if (!value) return { choice: '', custom: '' }
  const a = findAgent(value)
  return a ? { choice: a.code, custom: '' } : { choice: OTHER_AGENT, custom: value }
}
export function agentValue({ choice, custom }) {
  if (choice !== OTHER_AGENT) return choice
  const text = String(custom || '').trim()
  return text ? findAgent(text)?.code ?? text : OTHER_AGENT
}

// Intervalo sugerido al elegir el agente: 5, 12 o null (la familia PQS obliga a elegir).
export const suggestedHydroYears = (type) => (findAgent(type) ?? findAgent(OTHER_AGENT)).hydro

// Solo para CALCULAR vencimientos de extintores guardados sin intervalo (antes del catálogo).
const TWELVE = ['pqs_abc', 'halotron', 'polvo_d'] // los mismos que ya contaban 12 años
export const fallbackHydroYears = (type) => (TWELVE.includes(findAgent(type)?.code) ? 12 : 5)

// Texto o número guardado -> 5 | 12 | n | 'no_aplica'; null si está vacío o no es válido.
export function parseHydro(value) {
  const text = key(value)
  if (text === 'noaplica' || text === 'na') return 'no_aplica'
  const n = Number(/^(\d+)(años?|anos?)?$/.exec(text)?.[1])
  return n >= 1 && n <= MAX_HYDRO_YEARS ? n : null
}

// Selector de intervalo: { choice, years } <-> valor guardado.
export function hydroState(value) {
  const v = parseHydro(value)
  if (v === null) return { choice: '', years: '' }
  return v === 'no_aplica' || HYDRO.some(h => h.code === v) ? { choice: String(v), years: '' } : { choice: 'otro', years: String(v) }
}
export function hydroValue({ choice, years }) {
  const v = parseHydro(choice === 'otro' ? years : choice)
  return choice === 'otro' && v === 'no_aplica' ? null : v
}
