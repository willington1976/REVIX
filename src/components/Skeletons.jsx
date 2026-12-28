import { LoadingView, useLoadTimeout } from './LoadingNote'

// Marcadores del mismo tamaño que las tarjetas, para que la pantalla no salte al cargar.
export default function Skeletons() {
  const late = useLoadTimeout(true)
  return (
    <div role="status" aria-label="Cargando">
      <div aria-hidden="true" className="card px-4 py-(--hoy-pad)">
        <div className="h-6 w-2/3 rounded-xs bg-line" />
        <div className="h-11 w-1/3 mt-3 rounded-xs bg-line" />
        <div className="h-2 mt-7 rounded-xs bg-line" />
      </div>
      <div aria-hidden="true" className="h-5 w-1/2 mt-(--hoy-section) mb-2 rounded-xs bg-line" />
      <div aria-hidden="true" className="grid gap-(--hoy-row-gap)">
        {[0, 1, 2].map(i => <div key={i} className="h-(--hoy-row) rounded-xl bg-line" />)}
      </div>
      {late && <LoadingView className="mt-3 text-ink-2" timedOut onRetry={() => window.location.reload()} />}
    </div>
  )
}
