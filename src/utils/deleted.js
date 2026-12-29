// Extintores eliminados (recuperables): `deleted: true`. No cuentan en ninguna parte de la app.
import { matchKey } from './normalize.js'

export const notDeleted = (ext) => ext.deleted !== true

const NOUN = { serial: 'este serial', placa: 'esta placa' }

// Mensaje si el serial o la placa coinciden con un extintor eliminado; '' si no.
export function deletedClash(list, values, fields = ['serial', 'placa']) {
  const field = fields.find(f => values[f] && list.some(e => e.deleted && matchKey(e[f]) === matchKey(values[f])))
  return field ? `Existe un extintor eliminado con ${NOUN[field]}; pide al admin que lo restaure` : ''
}
