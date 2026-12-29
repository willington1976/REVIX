// ÚNICO lugar de las unidades y capacidades habituales por agente. Son avisos, no errores.
// Sin imports: se copia a functions/shared/.
export const MAX_CAPACITY = { lb: 350, kg: 160, g: 160000, L: 200, gal: 50 }
const VOLUME_UNITS = ['L', 'gal']
const WEIGHT_UNITS = ['lb', 'kg', 'g']
const BY_WEIGHT = ['CO2', 'PQS (Polvo Químico Seco)', 'Clase D']
const BY_VOLUME = ['Agua', 'Espuma AFFF']

export function capacityWarnings(type, capacity, unit) {
  const warnings = []
  if ((BY_WEIGHT.includes(type) && VOLUME_UNITS.includes(unit)) || (BY_VOLUME.includes(type) && WEIGHT_UNITS.includes(unit))) {
    warnings.push({ field: 'capacityUnit', message: `Unidad poco común para ${type}: ${unit}` })
  }
  if (Number(capacity) > MAX_CAPACITY[unit]) {
    warnings.push({ field: 'capacity', message: `Capacidad inusual: ${capacity} ${unit} (lo habitual es hasta ${MAX_CAPACITY[unit]} ${unit})` })
  }
  return warnings
}
