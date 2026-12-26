// Estado vacío: ilustración lineal (etiqueta sin datos), título, explicación y acción opcional.
export function EmptyArt({ className = 'w-[200px]' }) {
  return (
    <svg viewBox="0 0 220 170" aria-hidden="true" className={`fill-none stroke-ink stroke-[3] ${className}`} strokeLinecap="round" strokeLinejoin="round">
      <path d="M110 2v18" strokeDasharray="4 5" />
      <path d="M68 40h84l22 22v100H46V62z" />
      <circle cx="110" cy="52" r="9" />
      <path d="M66 96h88" strokeDasharray="8 7" /><path d="M66 118h88" strokeDasharray="8 7" /><path d="M66 140h52" strokeDasharray="8 7" />
    </svg>
  )
}

export function EmptyState({ title, text, action, art = true, className = '' }) {
  return (
    <div className={`flex flex-col items-center text-center px-7 py-10 gap-3 ${className}`}>
      {art && <EmptyArt />}
      <h2 className="font-cond-x font-extrabold text-[34px] leading-none text-balance">{title}</h2>
      {text && <p className="text-[17px] text-ink-2 max-w-[30ch] text-balance">{text}</p>}
      {action}
    </div>
  )
}
