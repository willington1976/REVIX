import { useEffect, useState } from 'react'
import { ActionButton } from './ui'

export const LOAD_TIMEOUT_MS = 15000

// true cuando `loading` lleva más de `ms` encendido
export function useLoadTimeout(loading, ms = LOAD_TIMEOUT_MS) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!loading) return
    const t = setTimeout(() => setLate(true), ms)
    return () => { clearTimeout(t); setLate(false) }
  }, [loading, ms])
  return loading && late
}

// Presentación pura (se prueba sin React DOM): mensaje de carga o, vencido el tiempo, aviso + Reintentar.
export function LoadingView({ label, timedOut, onRetry, className = '' }) {
  if (!timedOut) return <p className={className} role="status">{label}</p>
  return (
    <div className={className} role="alert">
      <p className="font-bold text-[16px] text-ink mb-2">Está tardando más de lo normal. Revisa tu conexión e inténtalo de nuevo.</p>
      <ActionButton variant="secondary" icon="refresh" block={false} onClick={onRetry}>Reintentar</ActionButton>
    </div>
  )
}

// Reemplaza al texto "Cargando…": pasado el límite ofrece Reintentar (por defecto recarga la pantalla).
export default function LoadingNote({ label, className = 'px-4 py-6 text-[16px] text-ink-2', onRetry = () => window.location.reload() }) {
  const timedOut = useLoadTimeout(true)
  return <LoadingView label={label} timedOut={timedOut} onRetry={onRetry} className={className} />
}
