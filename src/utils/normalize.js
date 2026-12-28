// Cómo se escribe cada tipo de dato. Se aplica AL GUARDAR, en la app y en las functions
// (se copia a functions/shared/): por eso este archivo no importa nada.
const clean = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
const upperFirst = (s) => s.replace(/^([^\p{L}\p{N}]*)(\p{Ll})/u, (_, before, letter) => before + letter.toLocaleUpperCase('es'))

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e'])

// Persona: mayúscula inicial en cada palabra, respetando tildes y ñ. Las partículas van en minúscula salvo al inicio.
export const titleName = (name) => clean(name).toLocaleLowerCase('es').split(' ')
  .map((word, i) => i && PARTICLES.has(word) ? word
    : word.replace(/(^|[\-'’.])(\p{L})/gu, (_, sep, letter) => sep + letter.toLocaleUpperCase('es')))
  .join(' ')

// Placa, serial y código OACI.
export const code = (v) => clean(v).toLocaleUpperCase('es')
export const nit = (v) => code(v).replace(/ /g, '')
export const email = (v) => String(v ?? '').replace(/\s+/g, '').toLowerCase()

// Texto libre: primera letra en mayúscula y el resto tal cual (siglas). Conserva los saltos de línea.
export const freeText = (v) => upperFirst(String(v ?? '').split('\n').map(clean).join('\n').trim())
// Nombre propio de organización, sede o zona.
export const properName = (v) => upperFirst(clean(v))

// Clave para comparar y buscar: sin mayúsculas, tildes, espacios ni guiones ("y-01" = "Y 01").
export const matchKey = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f\s-]/g, '').toLowerCase()
