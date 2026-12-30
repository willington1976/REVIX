// Campos del extintor que salen del catálogo (utils/catalog.js): los usan el registro y la ficha.
import { useId } from 'react'
import { Field, inputCls } from './ui'
import { AGENTS, HOMOLOGATION, HYDRO, MAX_HYDRO_YEARS, OTHER_AGENT, UNITS, findAgent, findHomologation, findUnit } from '../utils/catalog'
import { capacityWarnings, parseCapacity } from '../utils/capacityRules'

// Un valor guardado que no esté en el catálogo se conserva como opción para no perderlo.
const Options = ({ list, value }) => (
  <>
    {list.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
    {value && !list.some(o => o.code === value) && <option value={value}>{value}</option>}
  </>
)

// value: { choice, custom } (agentState / agentValue)
export function AgentField({ label, value, onChange, error }) {
  const other = value.choice === OTHER_AGENT
  return (
    <>
      <Field label={label} error={other ? '' : error}>
        <select value={value.choice} onChange={e => onChange({ ...value, choice: e.target.value })} className={inputCls}>
          <option value="">Selecciona tipo</option>
          <Options list={AGENTS} />
        </select>
      </Field>
      {other && (
        <Field label="Especifica el tipo" error={error}>
          <input value={value.custom} onChange={e => onChange({ ...value, custom: e.target.value })}
            placeholder="Ej: Halón 1301, Agua nebulizada..." className={inputCls} />
        </Field>
      )}
    </>
  )
}

// Las capacidades del agente son sugerencias (datalist): siempre se puede escribir otra.
export function CapacityFields({ label, type, capacity, unit, onCapacity, onUnit, error }) {
  const id = useId()
  const suggestions = findAgent(type)?.capacities ?? []
  // Los mismos avisos de la importación: informan, no impiden guardar.
  const warnings = capacityWarnings(type, parseCapacity(capacity, unit).value, unit)
  return (
    <div className="grid grid-cols-[1fr_7rem] gap-3.5">
      <Field label={label} error={error}>
        <input inputMode="decimal" list={id} value={capacity} onChange={e => onCapacity(e.target.value)} placeholder="5" className={`${inputCls} num`} />
        <datalist id={id}>{suggestions.map(c => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label="Unidad">
        <select value={findUnit(unit)?.code ?? unit} onChange={e => onUnit(e.target.value)} className={inputCls}>
          <Options list={UNITS} value={findUnit(unit) ? '' : unit} />
        </select>
      </Field>
      {warnings.length > 0 && (
        <div role="status" className="col-span-2 -mt-1.5 alert-warn px-3 py-2 text-[14px]">
          {warnings.map(w => <p key={w.field}>{w.message}</p>)}
        </div>
      )}
    </div>
  )
}

// value: { choice, years } (hydroState / hydroValue)
export function HydroField({ value, onChange, error }) {
  return (
    <Field label="Intervalo hidrostático" error={error}>
      <select value={value.choice} onChange={e => onChange({ ...value, choice: e.target.value })} className={inputCls}>
        <option value="">Selecciona</option>
        {HYDRO.map(h => <option key={h.code} value={h.code}>{h.label}</option>)}
      </select>
      {value.choice === 'otro' && (
        <input type="number" min="1" max={MAX_HYDRO_YEARS} value={value.years} onChange={e => onChange({ ...value, years: e.target.value })}
          aria-label="Años del intervalo" placeholder={`Años (1 a ${MAX_HYDRO_YEARS})`} className={`${inputCls} num mt-2`} />
      )}
    </Field>
  )
}

export function HomologationField({ value, onChange }) {
  const code = findHomologation(value)?.code ?? value ?? ''
  return (
    <Field label="Homologación">
      <select value={code} onChange={e => onChange(e.target.value)} className={inputCls}>
        <option value="">Selecciona</option>
        <Options list={HOMOLOGATION} value={code} />
      </select>
    </Field>
  )
}
