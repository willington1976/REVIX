import { Icon } from './Icon'

// Hoja inferior (bottom sheet). Solo presentación: el padre decide cuándo mostrarla y qué hace onClose.
export function Sheet({ onClose, title, subtitle, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-scrim flex items-end justify-center" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        className="w-full max-w-[480px] bg-card border-t-2 border-ink rounded-t-xl pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-h-[92vh] overflow-y-auto">
        <div className="w-11 h-[5px] bg-rule rounded-xs mx-auto mb-2" />
        {title && (
          <h3 className="px-4 pt-1 pb-3 font-cond font-bold text-[24px] leading-[1.1]">
            {title}
            {subtitle && <small className="block font-sans font-normal text-[15px] text-ink-2 mt-0.5">{subtitle}</small>}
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
      className={`flex items-center gap-3.5 w-full min-h-[60px] px-4 text-left font-bold text-[18px] border-t border-rule ${danger ? 'text-red' : 'text-ink'} ${className}`}>
      {icon && <Icon name={icon} />}
      <span className="flex-1">{children}</span>
    </button>
  )
}
