// Estado vacío: ilustración lineal (ficha sin datos), título, explicación y acción opcional.
export function EmptyArt({ className = 'w-24' }) {
  return (
    <svg viewBox="0 0 220 170" aria-hidden="true" className={`fill-none stroke-border stroke-[4] ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <rect x="46" y="20" width="128" height="140" rx="10" />
      <path d="M68 62h84M68 92h84M68 122h52" />
    </svg>
  )
}

export function EmptyState({ title, text, action, art = true, className = '' }) {
  return (
    <div className={`flex flex-col items-center text-center px-7 py-10 gap-3 ${className}`}>
      {art && <EmptyArt />}
      <h2 className="font-title text-[22px] leading-tight text-balance">{title}</h2>
      {text && <p className="text-ink-2 max-w-[30ch] text-balance">{text}</p>}
      {action}
    </div>
  )
}
