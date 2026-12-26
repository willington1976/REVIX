// Campo de fecha: etiqueta + input date con cifras en Archivo tabular.
export function DateField({ label, className = '', inputClassName = '', ...rest }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="block font-bold text-[15px] mb-1.5">{label}</span>}
      <input type="date" {...rest}
        className={`num w-full h-14 px-3.5 bg-card border-2 border-rule rounded-md text-[17px] focus:border-ink ${inputClassName}`} />
    </label>
  )
}
