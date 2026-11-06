// Escrituras tolerantes a la falta de conexión.
// Con la caché persistente de Firestore, setDoc/updateDoc/deleteDoc se aplican en local de inmediato
// y se sincronizan solos; pero su promesa solo se resuelve cuando responde el servidor. Sin conexión
// no hay que esperarla (bloquearía la interfaz): se deja corriendo y se avisa al usuario.
import { toast } from './toast'

export const OFFLINE_MESSAGE = 'Guardado — se sincronizará al recuperar conexión'
export const ACK_TIMEOUT_MS = 4000

// -> 'synced' | 'queued'. Lanza si el servidor rechaza la escritura (p. ej. permisos).
export async function commit(writePromise, { timeoutMs = ACK_TIMEOUT_MS, isOnline = () => navigator.onLine !== false, notify = toast } = {}) {
  // Evita "unhandled rejection" cuando no esperamos el resultado
  const settled = writePromise.then(() => 'synced')
  settled.catch(err => console.error('La escritura diferida fue rechazada al sincronizar:', err))

  if (!isOnline()) { notify(OFFLINE_MESSAGE); return 'queued' }

  // Con "conexión" pero sin respuesta (red mala): no bloquear más de unos segundos
  let timer
  const timeout = new Promise(res => { timer = setTimeout(() => res('queued'), timeoutMs) })
  try {
    const out = await Promise.race([settled, timeout])
    if (out === 'queued') notify(OFFLINE_MESSAGE)
    return out
  } finally { clearTimeout(timer) }
}
