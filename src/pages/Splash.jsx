import { Logo } from '../components/ui'

// Shown while Firebase checks auth state
export default function Splash() {
  return (
    <div className="bg-page min-h-dvh flex flex-col items-center justify-center gap-8" role="status" aria-label="Cargando">
      <Logo size="lg" sub />
      <div className="flex gap-2.5" aria-hidden="true">
        {['bg-red-num', 'bg-yellow-num', 'bg-green-num'].map((color, i) => (
          <span key={color} className={`size-2.5 rounded-full ${color} animate-load-dot motion-reduce:opacity-70`} style={{ animationDelay: `${i * 0.16}s` }} />
        ))}
      </div>
    </div>
  )
}
