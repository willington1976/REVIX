// Escrituras tolerantes a la falta de conexión.
// Con la caché persistente de Firestore, setDoc/updateDoc/deleteDoc se aplican en local de inmediato
// y se sincronizan solas; pero su promesa solo se resuelve cuando responde el servidor. Sin conexión
// no hay que esperarla (bloquearía la interfaz): se deja corriendo y se avisa al usuario, sin dar
// por "Guardado" lo que aún está pendiente: se avisa "Pendiente de sincronizar" y, cuando el servidor
// confirma (metadata.hasPendingWrites == false), "Guardado". Si el servidor la rechaza, se muestra el error.
import { onSnapshot } from 'firebase/firestore'
import { toast } from './toast'
import { errorText } from './errorText'

export const OFFLINE_MESSAGE = 'Pendiente de sincronizar — se enviará al recuperar conexión'
export const SYNCED_MESSAGE = 'Guardado'
export const ACK_TIMEOUT_MS = 4000

const watchPending = (ref, cb) =>
  onSnapshot(ref, { includeMetadataChanges: true }, s => cb(s.metadata.hasPendingWrites), () => cb(true))

// -> 'synced' | 'queued'. Lanza si el servidor rechaza la escritura (p. ej. permisos) mientras se espera.
// ref (opcional): documento escrito; permite confirmar con hasPendingWrites. onSynced: al confirmar el servidor.
export async function commit(writePromise, { timeoutMs = ACK_TIMEOUT_MS, isOnline = () => navigator.onLine !== false, notify = toast, ref, watch = watchPending, onSynced } = {}) {
  let queued = false, done = false, stopWatch
  const ack = () => {
    if (done) return
    done = true
    stopWatch?.()
    onSynced?.()
    if (queued) notify(SYNCED_MESSAGE)
  }
  // Evita "unhandled rejection" cuando no esperamos el resultado
  const settled = writePromise.then(() => { ack(); return 'synced' })
  settled.catch(err => {
    console.error('La escritura fue rechazada al sincronizar:', err)
    if (!done) { done = true; stopWatch?.(); if (queued) notify('No se pudo guardar: ' + (errorText(err)), { ms: 8000 }) }
  })
  const markQueued = () => {
    queued = true
    notify(OFFLINE_MESSAGE)
    if (ref && !done) { try { stopWatch = watch(ref, pending => { if (!pending) ack() }) } catch { /* sin vigilante: confirma la promesa */ } }
  }

  if (!isOnline()) { markQueued(); return 'queued' }

  // Con "conexión" pero sin respuesta (red mala): no bloquear más de unos segundos
  let timer
  const timeout = new Promise(res => { timer = setTimeout(() => res('queued'), timeoutMs) })
  try {
    const out = await Promise.race([settled, timeout])
    if (out === 'queued') markQueued()
    return out
  } finally { clearTimeout(timer) }
}
