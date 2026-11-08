// Manómetro: arco ROJO (descargado), VERDE (operativo) y ROJO (sobrecargado). Nunca amarillo.
export function GaugeIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 300 114" role="img" aria-label="Manómetro: rojo a la izquierda, verde en el centro, rojo a la derecha"
      className={`block w-full h-auto fill-none stroke-ink ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <path d="M78 86A72 72 0 0 1 99.1 35.1" stroke="var(--color-red)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M99.1 35.1A72 72 0 0 1 200.9 35.1" stroke="var(--color-green)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M200.9 35.1A72 72 0 0 1 222 86" stroke="var(--color-red)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M150 86 160.4 27" strokeWidth="5" />
      <circle cx="150" cy="86" r="8" fill="var(--color-ink)" stroke="none" />
      <g stroke="none" fill="var(--color-ink)" fontWeight="700" fontSize="13" textAnchor="middle" fontFamily="var(--font-sans)">
        <text x="78" y="108">Recargar</text><text x="150" y="108">OK</text><text x="222" y="108">Sobrecargado</text>
      </g>
    </svg>
  )
}
