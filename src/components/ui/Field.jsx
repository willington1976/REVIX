import { labelCls } from './fields'
import { Icon } from './Icon'

// Error de un campo: en rojo, debajo del control.
export function FieldError({ children }) {
  return children ? <p role="alert" className="field-error text-[14px] text-red mt-1">{children}</p> : null
}

// Error de una acción (guardar, eliminar...): recuadro junto al botón que la lanzó.
export function ErrorNote({ children, className = '' }) {
  return children ? (
    <div role="alert" className={`flex items-start gap-2.5 alert-danger px-3.5 py-2.5 text-[15px] font-medium text-left ${className}`}>
      <Icon name="alert" size={20} />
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

// Sección de formulario: título y línea fina y campos apilados.
export function Section({ title, children }) {
  return (
    <section>
      <h2 className="font-title text-[18px] leading-tight pb-2 mb-3.5 border-b border-border">{title}</h2>
      <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start">{children}</div>
    </section>
  )
}
