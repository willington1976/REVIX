// Etiquetas de firma del PDF, configurables por organización
// (organizations/{orgId}.signatureLabels). Sin configurar se usan estos valores neutros.
export const DEFAULT_SIGNATURE_LABELS = {
  inspector: 'Inspector',
  responsable: 'Responsable de la sede',
  supervisor: 'Supervisor',
  column: 'FIRMA DE QUIEN\nEFECTUO LA\nREVISION', // título de la columna de firma en la tabla
}

// Combina lo configurado con los valores por defecto (ignora campos vacíos).
export function resolveSignatureLabels(custom) {
  const out = { ...DEFAULT_SIGNATURE_LABELS }
  for (const k of Object.keys(out)) {
    const v = typeof custom?.[k] === 'string' ? custom[k].trim() : ''
    if (v) out[k] = v
  }
  return out
}
