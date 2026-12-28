import { OTHER } from './otherOption'

// Selector "usuario de la lista o Otro (texto libre)". Vacío = la línea sale en blanco.
export const NO_SIGNER = { choice: '', custom: '' }
export const signerName = (s) => (s?.choice === OTHER ? s.custom.trim() : s?.choice || '')

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e'])

// Mayúscula inicial en cada palabra, respetando tildes y ñ. Las partículas van en minúscula salvo al inicio.
export const titleName = (name) => String(name ?? '').trim().toLocaleLowerCase('es').split(/\s+/)
  .map((word, i) => i && PARTICLES.has(word) ? word
    : word.replace(/(^|[\-'’.])(\p{L})/gu, (_, sep, letter) => sep + letter.toLocaleUpperCase('es')))
  .join(' ')
