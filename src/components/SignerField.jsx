import { OTHER } from '../utils/otherOption'
import { Field, inputCls, typed } from './ui'

export default function SignerField({ label, names, value, onChange }) {
  const { choice, custom } = value
  // Al retomar sin conexión la lista puede no estar: la elección guardada se conserva.
  const options = choice && choice !== OTHER && !names.includes(choice) ? [choice, ...names] : names
  return (
    <Field label={`${label} (opcional)`}>
      <select aria-label={label} value={choice} onChange={e => onChange({ ...value, choice: e.target.value })} className={inputCls}>
        <option value="">Ninguno</option>
        {options.map(n => <option key={n} value={n}>{n}</option>)}
        <option value={OTHER}>Otro: escribir nombre</option>
      </select>
      {choice === OTHER && (
        <input aria-label={`Nombre: ${label}`} {...typed.person} value={custom} onChange={e => onChange({ ...value, custom: e.target.value })}
          maxLength={80} placeholder="Nombre y apellidos" className={`${inputCls} mt-2`} />
      )}
    </Field>
  )
}
