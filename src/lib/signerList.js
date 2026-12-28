// Lista de posibles firmantes, guardada en el dispositivo para las inspecciones sin conexión.
import { createStore, get, set } from 'idb-keyval'
import { listOrgSigners } from './userAdmin'

let _store
const store = () => (_store ??= createStore('revix-signers', 'kv'))

// Nunca lanza: sin lista queda "Otro: escribir nombre".
export async function loadSigners(orgId) {
  try {
    const list = await listOrgSigners({ orgId })
    try { await set(orgId, list, store()) } catch { /* sin copia local */ }
    return list
  } catch {
    try { return (await get(orgId, store())) || [] } catch { return [] }
  }
}
