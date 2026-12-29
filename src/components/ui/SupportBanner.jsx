import { Icon } from './Icon'

// Banda fija del modo soporte (solo lectura). Recibe los datos por props.
export function SupportBanner({ orgName, onExit, height, text }) {
  return (
    <div className="fixed top-0 inset-x-0 app-width z-[200] bg-page" style={{ height }}>
      <div className="h-full alert-warn flex items-center gap-2.5 px-4 font-medium text-[14px] leading-tight">
      <Icon name="lock" size={18} />
      <span className="flex-1 min-w-0 text-balance">{text ?? `Modo soporte — ${orgName} — solo lectura`}</span>
      <button type="button" onClick={onExit}
        className="shrink-0 h-12 px-3 text-ink underline underline-offset-4 text-[15px]">
        Salir
      </button>
      </div>
    </div>
  )
}
