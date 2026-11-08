import { Logo } from '../components/ui'

// Shown while Firebase checks auth state
export default function Splash() {
  return (
    <div className="grid-bg min-h-dvh flex flex-col items-center justify-center gap-8" role="status" aria-label="Cargando">
      <Logo size="lg" sub />
      <div className="flex gap-2" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <span key={i} className="size-3 bg-ink animate-pulse" style={{ animationDelay: `${i * 0.2}s` }} />
        ))}
      </div>
    </div>
  )
}
