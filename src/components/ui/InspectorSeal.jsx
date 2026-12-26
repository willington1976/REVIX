// Sello del inspector: el ÚNICO elemento con borde doble y rotación del sistema.
export function InspectorSeal({ word = 'Conforme', date, who, animate = false, className = '' }) {
  return (
    <div role="img" aria-label={`Sello del inspector: ${word}${date ? ', ' + date : ''}${who ? ', ' + who : ''}`}
      className={`border-[6px] border-double border-green text-green rounded-md px-2.5 pt-2 pb-[9px] text-center font-cond-x uppercase mix-blend-multiply ${animate ? 'animate-stamp-in' : '-rotate-[7deg]'} ${className}`}>
      <div className="font-black text-[44px] leading-[.9] tracking-[.04em]">{word}</div>
      {date && (
        <span className="block border-y-2 border-green my-1.5 pt-[3px] pb-px font-cond font-extrabold text-[17px] tracking-[.05em] tabular-nums whitespace-pre">
          {date}
        </span>
      )}
      {who && <div className="font-cond font-bold text-[14px] tracking-[.08em]">{who}</div>}
    </div>
  )
}
