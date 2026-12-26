import { Icon } from './Icon'

// Fila con casilla: sin revisar (vacía), cumple (chulo verde) o no cumple (X roja).
export function CheckRow({ state = 'idle', index, children, status, className = '', ...rest }) {
  const box = state === 'ok' ? 'bg-green border-green text-white'
    : state === 'no' ? 'bg-red border-red text-white'
    : 'bg-surface border-border'
  const tone = state === 'ok' ? 'text-green' : state === 'no' ? 'text-red' : 'text-ink-2'
  return (
    <div className={`flex items-center gap-3.5 min-h-14 px-4 py-2 border-b border-line ${className}`} {...rest}>
      {index != null && <span className="num text-[15px] w-[18px] text-ink-3">{index}</span>}
      <span className={`size-6 shrink-0 border rounded-xs flex items-center justify-center ${box}`}>
        {state === 'ok' && <Icon name="check" size={16} strokeWidth={3} />}
        {state === 'no' && <Icon name="x" size={16} strokeWidth={3} />}
      </span>
      <span className="flex-1 min-w-0 leading-snug">{children}</span>
      {status && <span className={`text-[14px] font-medium ${tone}`}>{status}</span>}
    </div>
  )
}
