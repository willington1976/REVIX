// Manómetro: arco ROJO (descargado), VERDE (operativo) y ROJO (sobrecargado). Nunca amarillo.
export function GaugeIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 300 114" role="img" aria-label="Manómetro: rojo a la izquierda, verde en el centro, rojo a la derecha"
      className={`block w-full h-auto fill-none stroke-ink ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <path d="M78 86A72 72 0 0 1 99.1 35.1" stroke="var(--color-red)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M99.1 35.1A72 72 0 0 1 200.9 35.1" stroke="var(--color-green)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M200.9 35.1A72 72 0 0 1 222 86" stroke="var(--color-red)" strokeWidth="16" strokeLinecap="butt" />
      <path d="M150 86 160.4 27" strokeWidth="3" />
      <circle cx="150" cy="86" r="8" fill="var(--color-ink)" stroke="none" />
      <g stroke="none" fill="var(--color-ink)" fontWeight="500" fontSize="13" textAnchor="middle" fontFamily="var(--font-sans)">
        <text x="78" y="108">Recargar</text><text x="150" y="108">OK</text><text x="222" y="108">Sobrecargado</text>
      </g>
    </svg>
  )
}

// Manguera con grieta de ejemplo: apoyo visual junto al texto del ítem.
export function HoseIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 300 114" role="img" aria-label="Manguera de extintor"
      className={`block w-full h-auto fill-none stroke-ink ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <rect x="30" y="38" width="34" height="38" rx="4" fill="var(--color-ink)" stroke="none" />
      <path d="M64 57C120 57 118 96 170 92S236 46 250 46" strokeWidth="14" />
      <path d="M64 57C120 57 118 96 170 92S236 46 250 46" stroke="var(--color-surface)" strokeWidth="7" />
      <rect x="248" y="32" width="26" height="28" rx="4" fill="var(--color-ink)" stroke="none" />
      <path d="M122 70l8-9-6-4 8-9" strokeWidth="2" />
    </svg>
  )
}
