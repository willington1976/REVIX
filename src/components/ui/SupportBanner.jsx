import { Icon } from './Icon'

// Banda fija del modo soporte (solo lectura). Recibe los datos por props.
export function SupportBanner({ orgName, onExit, height }) {
  return (
    <div className="fixed top-0 inset-x-0 z-[200] bg-yellow text-ink border-b-2 border-ink flex items-center gap-2.5 px-4 font-extrabold text-[14px] leading-tight"
      style={{ height }}>
      <Icon name="lock" size={18} />
      <span className="flex-1 min-w-0 text-balance">Modo soporte — {orgName} — solo lectura</span>
      <button type="button" onClick={onExit}
        className="shrink-0 min-h-10 px-3 border-2 border-ink rounded-md font-cond font-bold uppercase tracking-[.03em] text-[15px]">
        Salir
      </button>
    </div>
  )
}
