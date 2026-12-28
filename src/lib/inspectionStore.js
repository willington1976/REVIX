// Inspección en curso, guardada en el dispositivo (IndexedDB vía idb-keyval) en cada cambio.
// Protege contra recargas, cierres del navegador o falta de batería a mitad de una inspección.
// Las fotos (Blob) se guardan tal cual: IndexedDB las soporta.
import { createStore, get, set, del } from 'idb-keyval'

let _store
const store = () => (_store ??= createStore('revix-inspection', 'current'))

export const inspectionKey = (orgId, uid) => `inspection:${orgId}:${uid}`

export const saveInspection = (orgId, uid, state) =>
  set(inspectionKey(orgId, uid), { ...state, savedAt: Date.now() }, store())

export const loadInspection = (orgId, uid) => get(inspectionKey(orgId, uid), store())

export const clearInspection = (orgId, uid) => del(inspectionKey(orgId, uid), store())

// Para las confirmaciones que llegan tarde: borra la copia solo si sigue siendo la que se envió.
export async function clearInspectionIf(orgId, uid, matches) {
  const saved = await loadInspection(orgId, uid)
  if (saved && matches(saved)) await clearInspection(orgId, uid)
}
