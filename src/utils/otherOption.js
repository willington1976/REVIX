// Campos "lista + Otro (texto libre)" (tipo de extintor, zona, ...).
// Un valor guardado que no esté en la lista se muestra como "Otro" con el texto precargado.
export const OTHER = 'Otro'

// valor guardado -> { choice, custom } para el selector y el campo de texto
export function toOptionState(value, options) {
  if (!value) return { choice: '', custom: '' }
  if (value !== OTHER && options.includes(value)) return { choice: value, custom: '' }
  return { choice: OTHER, custom: value === OTHER ? '' : value }
}

// { choice, custom } -> valor a guardar ('' si no se eligió nada)
export function fromOptionState({ choice, custom }) {
  return choice === OTHER ? (custom.trim() || OTHER) : choice
}
