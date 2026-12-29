// Avisos de unidad y capacidad inusual (no son errores). Agentes y unidades salen del catálogo.
// Se copia a functions/shared/.
import { findAgent, findUnit } from './catalog.js'

export const MAX_CAPACITY = { lb: 350, kg: 160, g: 160000, L: 200, gal: 50 }
const VOLUME_UNITS = ['L', 'gal']
const WEIGHT_UNITS = ['lb', 'kg', 'g']
const BY_WEIGHT = ['pqs', 'co2', 'polvo_d']
const BY_VOLUME = ['agua', 'espuma']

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
