// Chulo que se dibuja (600ms; `short` 200ms). Sin animación queda completo.
export function DrawCheck({ size = 24, strokeWidth = 2, animate = true, short = false, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M20 6 9 17l-5-5" pathLength="1" className={animate ? (short ? 'draw draw-short' : 'draw') : undefined} />
    </svg>
  )
}
