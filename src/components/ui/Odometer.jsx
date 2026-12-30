// Contador que gira: solo cuando el valor cambia respecto al último visto en esta sesión.
import { useEffect, useState } from 'react'
import { reducedMotion } from '../../lib/motion'

const seen = new Map()

export function Odometer({ id, value }) {
  const [state, setState] = useState(() => ({ value, from: seen.get(id) }))
  if (state.value !== value) setState({ value, from: state.value })
  useEffect(() => { seen.set(id, value) }, [id, value])

  const { from } = state
  if (from === undefined || from === value || reducedMotion()) return value
  const next = String(value)
  const prev = String(from).padStart(next.length, ' ')
  const direction = value > from ? 'odo-up' : 'odo-down'
  // El dígito anterior va en un pseudo-elemento: el texto del nodo es siempre el valor nuevo.
  return (
    <span key={`${from}>${value}`} className={`num ${direction}`} onAnimationEnd={() => setState({ value, from: undefined })}>
      {[...next].map((digit, i) => (digit === prev[i] ? digit : (
        <span key={i} className="odo"><span data-from={prev[i]}>{digit}</span></span>
      )))}
    </span>
  )
}
