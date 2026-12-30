import { LoadingView, useLoadTimeout } from './LoadingNote'

// Esqueletos estáticos, con la forma del contenido: la pantalla no salta al cargar.
export const Bone = ({ className = '' }) => <div className={`rounded-xs bg-line ${className}`} />

// Envoltorio común: anuncia la carga y, si tarda demasiado, ofrece Reintentar.
export function Loading({ children, className = '', onRetry = () => window.location.reload() }) {
  const late = useLoadTimeout(true)
  return (
    <div role="status" aria-busy="true" aria-label="Cargando" className={className}>
      <div aria-hidden="true">{children}</div>
      {late && <LoadingView className="mt-3 px-4 text-ink-2" timedOut onRetry={onRetry} />}
    </div>
  )
}

export const SIX = [0, 1, 2, 3, 4, 5]

// Hoy: tarjeta del mes y las tres filas de estado.
export default function Skeletons() {
  return (
    <Loading>
      <div className="card px-4 py-(--hoy-pad)">
        <Bone className="h-6 w-2/3" />
        <Bone className="h-11 w-1/3 mt-3" />
        <Bone className="h-2 mt-7" />
      </div>
      <Bone className="h-5 w-1/2 mt-(--hoy-section) mb-2" />
      <div className="grid gap-(--hoy-row-gap)">
        {[0, 1, 2].map(i => <div key={i} className="h-(--hoy-row) rounded-xl bg-line" />)}
      </div>
    </Loading>
  )
}
