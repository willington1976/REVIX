import { Icon } from './Icon'

// Una casilla por ítem con su resultado: chulo (ok), X (no) o vacía; la actual, con anillo de tinta.
export function ProgressBoxes({ results = [], current, small = false, className = '' }) {
  return (
    <ol className={`grid gap-1 list-none ${className}`} style={{ gridTemplateColumns: `repeat(${results.length}, minmax(0,1fr))` }}>
      {results.map((r, i) => {
        const tone = r === 'ok' ? 'bg-green border-green text-white'
          : r === 'no' ? 'bg-red border-red text-white'
          : 'bg-surface border-border'
        return (
          <li key={i} className={`aspect-square flex items-center justify-center rounded-xs border ${tone} ${i === current ? 'outline-2 outline-ink' : ''}`}>
            {r === 'ok' && <Icon name="check" size={small ? 12 : 18} strokeWidth={3} />}
            {r === 'no' && <Icon name="x" size={small ? 12 : 18} strokeWidth={3} />}
          </li>
        )
      })}
    </ol>
  )
}
