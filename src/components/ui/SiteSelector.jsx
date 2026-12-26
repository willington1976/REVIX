import { Icon } from './Icon'

// Selector de sede (presentación). Las <option> las aporta el padre.
export function SiteSelector({ label = 'Sede', className = '', children, ...rest }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="block font-bold text-[15px] mb-1.5">{label}</span>}
      <span className="relative flex items-center">
        <Icon name="pin" className="absolute left-3.5 pointer-events-none" />
        <select {...rest}
          className="w-full h-14 pl-12 pr-10 appearance-none bg-card border-2 border-rule rounded-md font-bold text-[17px] focus:border-ink">
          {children}
        </select>
        <Icon name="down" className="absolute right-3 pointer-events-none" />
      </span>
    </label>
  )
}
