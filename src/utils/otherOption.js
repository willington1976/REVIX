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

// Zona: opciones de la sede + "Otro". Si la sede no tiene zonas, solo texto libre.
// -> { freeOnly, options, choice, custom }
export function zoneModel(zones, value) {
  if (!zones || zones.length === 0) return { freeOnly: true, options: [], choice: '', custom: value || '' }
  const options = [...zones, OTHER]
  return { freeOnly: false, options, ...toOptionState(value, options) }
}

// Nuevo valor de la zona tras elegir una opción (choice) o escribir texto (custom).
export function zoneValue(model, patch) {
  if (model.freeOnly) return patch.custom ?? model.custom
  return fromOptionState({ choice: patch.choice ?? model.choice, custom: patch.custom ?? model.custom })
}
