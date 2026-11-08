import { labelCls } from './fields'

// Etiqueta + control de formulario.
export function Field({ label, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label className={labelCls}>{label}</label>}
      {children}
    </div>
  )
}

// Sección de formulario: título con regla gruesa y campos apilados.
export function Section({ title, children }) {
  return (
    <section>
      <h2 className="font-cond font-bold text-[22px] leading-tight pb-1 mb-3.5 border-b-2 border-ink">{title}</h2>
      <div className="flex flex-col gap-3.5">{children}</div>
    </section>
  )
}
