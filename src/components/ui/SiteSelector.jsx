import { Icon } from './Icon'

// Selector de sede (presentación). Las <option> las aporta el padre.
export function SiteSelector({ label = 'Sede', icon = 'pin', className = '', children, ...rest }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="block font-medium text-[14px] mb-1.5">{label}</span>}
      <span className="relative flex items-center">
        <Icon name={icon} size={20} className="text-ink-3 absolute left-3.5 pointer-events-none" />
        <select {...rest}
          className="w-full h-12 pl-11 pr-10 appearance-none bg-surface border border-border rounded-md text-[16px]">
          {children}
        </select>
        <Icon name="down" size={20} className="text-ink-3 absolute right-3 pointer-events-none" />
      </span>
    </label>
  )
}
