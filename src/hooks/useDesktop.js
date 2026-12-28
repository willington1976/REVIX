import { useSyncExternalStore } from 'react'

// Mismo corte que `lg:` en Tailwind. Solo para lo que no se puede resolver con clases.
const QUERY = '(min-width: 64rem)'
const media = () => window.matchMedia?.(QUERY)
const subscribe = (cb) => { const m = media(); m?.addEventListener('change', cb); return () => m?.removeEventListener('change', cb) }

export function useDesktop() {
  return useSyncExternalStore(subscribe, () => !!media()?.matches)
}
