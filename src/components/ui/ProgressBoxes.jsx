import { Icon } from './Icon'

// Una casilla por ítem con su resultado: chulo (ok), X (no) o vacía; la actual con borde grueso.
export function ProgressBoxes({ results = [], current, small = false, className = '' }) {
  return (
    <ol className={`grid ${small ? 'gap-0.5' : 'gap-1'} list-none ${className}`} style={{ gridTemplateColumns: `repeat(${results.length}, minmax(0,1fr))` }}>
      {results.map((r, i) => {
        const base = `aspect-square flex items-center justify-center rounded-xs ${small ? 'border-[1.5px]' : 'border-2'}`
        const tone = r === 'ok' ? 'bg-green border-green text-white'
          : r === 'no' ? 'bg-card border-red text-red shadow-[inset_0_0_0_2px_var(--color-red)]'
          : 'bg-card border-rule'
        return (
          <li key={i} className={`${base} ${tone} ${i === current ? '!border-4 !border-ink' : ''}`}>
            {r === 'ok' && <Icon name="check" size={small ? 12 : 20} strokeWidth={3} />}
            {r === 'no' && <Icon name="x" size={small ? 12 : 20} strokeWidth={3} />}
          </li>
        )
      })}
    </ol>
  )
}
