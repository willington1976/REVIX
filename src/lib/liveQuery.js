// Lecturas compartidas: getDocs con conexión espera siempre al servidor. onSnapshot entrega la caché
// al instante y la suscripción sigue viva al cambiar de pantalla, hasta que cambia la sesión.
import { useCallback, useSyncExternalStore } from 'react'
import { onSnapshot } from 'firebase/firestore'
import { useOnlineStatus } from '../hooks/useOnlineStatus'

const store = new Map() // clave -> { state, watchers, stop }
const WAITING = {}

export function clearLive() {
  store.forEach(e => e.stop?.())
  store.clear()
}

function open(key, makeQuery) {
  const known = store.get(key)
  if (known && !known.state.error) return known
  const entry = { state: WAITING, watchers: new Set() }
  store.set(key, entry)
  const emit = (state) => { entry.state = state; entry.watchers.forEach(f => f()) }
  entry.stop = onSnapshot(makeQuery(), { includeMetadataChanges: true },
    snap => emit({
      // Una consulta trae `docs`; un documento suelto es una lista de 0 o 1.
      // 'estimate': un informe recién emitido ya trae su hora y queda en su sitio.
      docs: (snap.docs ?? (snap.exists() ? [snap] : [])).map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })),
      fromCache: !!snap.metadata?.fromCache,
    }),
    error => { console.error(error); emit({ error }) })
  return entry
}

const NONE = []

// key null: sin lectura. `loading`: aún no hay nada que mostrar. `missing`: sin conexión y sin caché.
// `stale`: lo que se ve aún no lo confirmó el servidor. keep false: se suelta al salir de la pantalla.
export function useLive(key, makeQuery, { keep = true } = {}) {
  const online = useOnlineStatus()
  const subscribe = useCallback((notify) => {
    if (!key) return () => {}
    const entry = open(key, makeQuery)
    entry.watchers.add(notify)
    return () => {
      entry.watchers.delete(notify)
      if (keep || entry.watchers.size || store.get(key) !== entry) return
      entry.stop?.()
      store.delete(key)
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const { docs, fromCache, error } = useSyncExternalStore(subscribe, () => store.get(key)?.state ?? WAITING)
  // Vacío desde la caché no es "no hay datos": con conexión se espera al servidor.
  const unconfirmed = !!docs && docs.length === 0 && fromCache
  return {
    docs: docs ?? NONE,
    loading: !error && (!docs || (unconfirmed && online)),
    missing: unconfirmed && !online,
    stale: !!fromCache,
    error,
  }
}
