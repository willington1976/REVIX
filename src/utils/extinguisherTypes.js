// Tipos de extintor (valores exactos que guarda el formulario en `type`)
// y vida útil por defecto de la prueba hidrostática (NTC 2885 / NFPA 10).
export const EXTINGUISHER_TYPES = [
  'PQS (Polvo Químico Seco)', 'CO2', 'Agua', 'Espuma AFFF', 'Halotron', 'Clase D', 'Otro',
]

const TWELVE_YEARS = ['PQS (Polvo Químico Seco)', 'Halotron', 'Clase D']

// 12 años: PQS, Halotron, Clase D. 5 años: CO2, Agua, Espuma AFFF, Otro y desconocidos.
// Sin coincidencias por texto: lo que no esté en la lista exacta es 5 años.
export function defaultHydroYears(type) {
  return TWELVE_YEARS.includes(type) ? 12 : 5
}

// Ubicaciones frecuentes dentro de una sede ("Otro" permite texto libre).
export const ZONES = ['Recepción','Pasillos','Oficinas','Salones','Laboratorios','Cocina',
  'Bodega','Parqueadero','Escaleras','Sala de máquinas','Zona común','Otro']
