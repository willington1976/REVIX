// Sello del inspector: anillo doble fino en tinta, con 3° de giro.
export function InspectorSeal({ word = 'Conforme', date, who, animate = false, className = '' }) {
  return (
    <div role="img" aria-label={`Sello del inspector: ${word}${date ? ', ' + date : ''}${who ? ', ' + who : ''}`}
      className={`border border-ink text-ink rounded-xl p-[3px] text-center ${animate ? 'animate-stamp-in' : ''} -rotate-3 ${className}`}>
      <div className="border border-ink rounded-md px-4 py-2">
        <div className="font-title text-[24px] leading-tight">{word}</div>
        {date && <span className="block num text-[14px] whitespace-pre">{date}</span>}
        {who && <div className="text-[14px] text-ink-2">{who}</div>}
      </div>
    </div>
  )
}
