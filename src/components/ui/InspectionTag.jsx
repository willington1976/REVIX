// Tarjeta de inspección: cartulina con esquinas troqueladas, ojal y cabecera roja con el serial.
const CLIP = 'polygon(28px 0,calc(100% - 28px) 0,100% 28px,100% 100%,0 100%,0 28px)'

export function InspectionTag({ serial, subtitle, icon, children, className = '', holeOnGrid = false }) {
  return (
    <div className={`relative bg-tag text-ink pt-11 ${className}`} style={{ clipPath: CLIP }}>
      <span aria-hidden="true"
        className={`absolute top-3 left-1/2 -ml-[11px] size-[22px] rounded-full shadow-[0_0_0_5px_var(--color-card),0_0_0_6px_var(--color-rule)] ${holeOnGrid ? 'bg-grid' : 'bg-paper'}`} />
      {serial && (
        <div className="flex items-center gap-3 bg-red text-white px-4 py-2.5">
          {icon && <span className="size-11 shrink-0 border-2 border-white rounded-xs flex items-center justify-center">{icon}</span>}
          <span className="min-w-0">
            <span className="block font-cond-x font-black text-[44px] leading-[.9] tracking-[.01em] tabular-nums break-words">{serial}</span>
            {subtitle && <small className="block text-[13px] font-bold">{subtitle}</small>}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}

// Rejilla de campos de la tarjeta (etiqueta pequeña + valor).
export function TagFields({ children }) {
  return <dl className="grid grid-cols-2 border-t-2 border-ink">{children}</dl>
}

export function TagField({ label, children, wide = false, left = false, body = false }) {
  return (
    <div className={`px-4 pt-[7px] pb-2 border-b border-ink ${wide ? 'col-span-2' : ''} ${left ? 'border-r' : ''}`}>
      <dt className="font-cond font-semibold text-[12px] tracking-[.06em] uppercase text-ink-2">{label}</dt>
      <dd className={body ? 'text-[15px] font-bold leading-snug' : 'font-cond font-bold text-[21px] leading-[1.1] tabular-nums break-words'}>{children}</dd>
    </div>
  )
}
