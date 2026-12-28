import { Icon } from './Icon'

// Hoja inferior (bottom sheet). Solo presentación: el padre decide cuándo mostrarla y qué hace onClose.
export function Sheet({ onClose, title, subtitle, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-scrim flex items-end lg:items-center justify-center lg:p-4" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        className="w-full app-width lg:max-w-[480px] bg-surface rounded-t-xl lg:rounded-xl shadow-sheet pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[92vh] overflow-y-auto">
        <div className="w-11 h-1 bg-border rounded-xs mx-auto mb-2 lg:invisible" />
        {title && (
          <h3 className="px-4 pt-1 pb-3 font-title text-[20px] leading-tight">
            {title}
            {subtitle && <small className="block font-sans font-normal text-[15px] text-ink-2 mt-1">{subtitle}</small>}
          </h3>
        )}
        {children}
      </div>
    </div>
  )
}

export function SheetAction({ icon, danger = false, className = '', children, ...rest }) {
  return (
    <button type="button" {...rest}
      className={`flex items-center gap-3.5 w-full min-h-14 px-4 text-left font-medium text-[16px] border-t border-line ${danger ? 'text-red' : 'text-ink'} ${className}`}>
      {icon && <Icon name={icon} />}
      <span className="flex-1">{children}</span>
    </button>
  )
}
