import { OTHER } from './otherOption'

// Selector "usuario de la lista o Otro (texto libre)". Vacío = la línea sale en blanco.
export const NO_SIGNER = { choice: '', custom: '' }
export const signerName = (s) => (s?.choice === OTHER ? s.custom.trim() : s?.choice || '')

// Mayúscula inicial en cada palabra, respetando tildes y ñ.
export const titleName = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es')
  .replace(/(^|[\s\-'’.])(\p{L})/gu, (_, sep, letter) => sep + letter.toLocaleUpperCase('es'))
