import { Icon } from './Icon'

// Fila con casilla: sin revisar (vacía), cumple (chulo verde) o no cumple (X roja con doble contorno).
export function CheckRow({ state = 'idle', index, children, status, className = '', ...rest }) {
  const box = state === 'ok' ? 'bg-green border-green text-white'
    : state === 'no' ? 'bg-card border-red text-red shadow-[inset_0_0_0_2px_var(--color-red)]'
    : 'bg-card border-ink'
  const tone = state === 'ok' ? 'text-green' : state === 'no' ? 'text-red' : 'text-ink-2'
  return (
    <div className={`flex items-center gap-3.5 min-h-14 px-4 py-2 border-b border-rule ${className}`} {...rest}>
      {index != null && <span className="font-cond-x font-bold text-[17px] w-[18px] text-ink-2 tabular-nums">{index}</span>}
      <span className={`size-8 shrink-0 border-2 rounded-xs flex items-center justify-center ${box}`}>
        {state === 'ok' && <Icon name="check" size={22} strokeWidth={3} />}
        {state === 'no' && <Icon name="x" size={22} strokeWidth={3} />}
      </span>
      <span className="flex-1 min-w-0 text-[16px] leading-snug">{children}</span>
      {status && <span className={`text-[14px] font-bold ${tone}`}>{status}</span>}
    </div>
  )
}
