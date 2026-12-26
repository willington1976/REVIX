import { labelCls } from './fields'
import { Icon } from './Icon'

// Error de un campo: en rojo, debajo del control.
export function FieldError({ children }) {
  return children ? <p role="alert" className="text-[14px] text-red mt-1">{children}</p> : null
}

// Error de una acción (guardar, eliminar...): recuadro junto al botón que la lanzó.
export function ErrorNote({ children, className = '' }) {
  return children ? (
    <div role="alert" className={`flex items-start gap-2.5 border-2 border-red bg-card rounded-md px-3.5 py-2.5 text-[15px] font-bold text-left ${className}`}>
      <Icon name="alert" className="text-red" />
      <p className="min-w-0 break-words">{children}</p>
    </div>
  ) : null
}

// Etiqueta + control de formulario.
export function Field({ label, error, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label className={labelCls}>{label}</label>}
      {children}
      <FieldError>{error}</FieldError>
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
