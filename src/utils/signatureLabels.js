// Cargos que firman el formato MSER 5.0-12-006, configurables por organización
// (organizations/{orgId}.signatureLabels). Sin configurar se usan los textos EXACTOS
// del formato original.
export const DEFAULT_SIGNATURE_LABELS = {
  inspector: 'Bombero Inspector',
  responsable: 'Oficial de Servicio',
  supervisor: 'Líder de Estación',
  column: 'FIRMA BOMBERO QUE EFECTUÓ LA REVISIÓN', // encabezado de la columna de firma
}

// Límites de caracteres de cada campo (los usa el editor de la organización).
export const SIGNATURE_LIMITS = { inspector: 40, responsable: 40, supervisor: 40, column: 50 }

// Textos que la migración sembró para El Yopal sin tildes ni formato:
// se muestran con la ortografía del formato, sin tocar Firestore.
const LEGACY = {
  'lider de estacion': DEFAULT_SIGNATURE_LABELS.supervisor,
  'firma bombero que efectuo la revision': DEFAULT_SIGNATURE_LABELS.column,
  'firma de quien efectuo la revision': 'FIRMA DE QUIEN EFECTUÓ LA REVISIÓN',
}

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Une saltos de línea y espacios en uno solo y corrige los textos heredados.
export function normalizeSignatureText(value) {
  const t = String(value ?? '').replace(/\s+/g, ' ').trim()
  return LEGACY[plain(t)] || t
}

// Combina lo configurado con los valores por defecto (ignora campos vacíos).
export function resolveSignatureLabels(custom) {
  const out = { ...DEFAULT_SIGNATURE_LABELS }
  for (const k of Object.keys(out)) {
    const v = typeof custom?.[k] === 'string' ? normalizeSignatureText(custom[k]) : ''
    if (v) out[k] = v
  }
  return out
}

// Valida los 4 textos del editor; devuelve { campo: mensaje } solo con los que fallan.
export function validateSignatureLabels(values) {
  const errors = {}
  for (const [k, max] of Object.entries(SIGNATURE_LIMITS)) {
    const len = String(values?.[k] ?? '').trim().length
    if (len > max) errors[k] = `Máximo ${max} caracteres (tiene ${len}).`
  }
  return errors
}
