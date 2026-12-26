// Formato actual: REVIX:{orgId}:{extinguisherId}
// Formato anterior (etiquetas ya impresas): ARFF:{airportCode}:{extinguisherId}
// En la migración orgId = airportCode, así que ambos formatos apuntan al mismo extintor.
const PREFIXES = ['REVIX', 'ARFF']

export function encodeQRPayload(orgId, extinguisherId) {
  return `REVIX:${orgId}:${extinguisherId}`
}

// Decodifica un QR a { orgId, extinguisherId }, o null si no es válido.
export function decodeQRPayload(raw) {
  if (typeof raw !== 'string') return null
  const parts = raw.trim().split(':')
  if (parts.length !== 3 || !PREFIXES.includes(parts[0]) || !parts[1] || !parts[2]) return null
  return { orgId: parts[1], extinguisherId: parts[2] }
}
