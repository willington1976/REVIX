// Ficha del equipo: serial, sede y campos separados por líneas finas.
export function InspectionTag({ serial, subtitle, icon, children, className = '' }) {
  return (
    <div className={`bg-surface border border-line rounded-xl text-ink overflow-hidden ${className}`}>
      {serial && (
        <div className="flex items-center gap-3 px-4 py-3">
          {icon && <span className="shrink-0 text-ink-3">{icon}</span>}
          <span className="min-w-0">
            <span className="block font-cond text-[32px] leading-none break-words">{serial}</span>
            {subtitle && <small className="block text-[14px] text-ink-2 mt-0.5">{subtitle}</small>}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}

// Rejilla de campos (etiqueta pequeña + valor).
export function TagFields({ children }) {
  return <dl className="grid grid-cols-2 border-t border-line">{children}</dl>
}

export function TagField({ label, children, wide = false, left = false }) {
  return (
    <div className={`px-4 py-2.5 border-b border-line ${wide ? 'col-span-2' : ''} ${left ? 'border-r' : ''}`}>
      <dt className="text-[13px] text-ink-3">{label}</dt>
      <dd className="text-[16px] font-medium leading-snug break-words">{children}</dd>
    </div>
  )
}
