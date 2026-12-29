// Avisos de unidad y capacidad inusual (no son errores). Agentes y unidades salen del catálogo.
// Se copia a functions/shared/.
import { findAgent, findUnit } from './catalog.js'

export const MAX_CAPACITY = { lb: 350, kg: 160, g: 160000, L: 200, gal: 50 }
const VOLUME_UNITS = ['L', 'gal']
const WEIGHT_UNITS = ['lb', 'kg', 'g']
const BY_WEIGHT = ['pqs', 'co2', 'polvo_d']
const BY_VOLUME = ['agua', 'espuma']

// Número de capacidad en formato colombiano -> { value: '2500' } o { error }.
// En gramos es entero y el punto o el espacio separan miles; en las demás unidades, coma o punto son decimales.
export function parseCapacity(input, rawUnit) {
  const text = String(input ?? '').trim()
  const grams = (findUnit(rawUnit)?.code ?? rawUnit) === 'g'
  const valid = grams ? /^([1-9]\d{0,2}([.\s]\d{3})+|\d+)$/ : /^\d+([.,]\d+)?$/
  const n = valid.test(text) ? Number(grams ? text.replace(/[.\s]/g, '') : text.replace(',', '.')) : 0
  if (n > 0) return { value: String(n) }
  return { error: grams ? 'En gramos escribe un número entero mayor que 0 (ej.: 2500)' : 'Escribe un número mayor que 0 (ej.: 2,5)' }
}

export function capacityWarnings(type, capacity, rawUnit) {
  const warnings = []
  const agent = findAgent(type), unit = findUnit(rawUnit)?.code ?? rawUnit
  if ((BY_WEIGHT.includes(agent?.family) && VOLUME_UNITS.includes(unit)) || (BY_VOLUME.includes(agent?.family) && WEIGHT_UNITS.includes(unit))) {
    warnings.push({ field: 'capacityUnit', message: `Unidad poco común para ${agent.label}: ${unit}` })
  }
  if (Number(capacity) > MAX_CAPACITY[unit]) {
    warnings.push({ field: 'capacity', message: `Capacidad inusual: ${capacity} ${unit} (lo habitual es hasta ${MAX_CAPACITY[unit]} ${unit})` })
  }
  return warnings
}
