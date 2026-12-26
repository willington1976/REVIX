// Campo de fecha: etiqueta + input date con cifras tabulares.
export function DateField({ label, className = '', inputClassName = '', ...rest }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="block font-medium text-[14px] mb-1.5">{label}</span>}
      <input type="date" {...rest}
        className={`num w-full h-12 px-3.5 bg-surface border border-border rounded-md text-[16px] ${inputClassName}`} />
    </label>
  )
}
