import { SiteSelector } from './ui'

// Selector de sede. No se renderiza si la organización tiene una sola sede.
export default function SiteSelect({ sites, value, onChange, allowAll = false, label = 'Sede' }) {
  if (!sites || sites.length <= 1) return null
  return (
    <SiteSelector label={label} value={value} onChange={e=>onChange(e.target.value)}>
      {allowAll ? <option value="">Todas las sedes</option> : <option value="">Selecciona sede</option>}
      {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
    </SiteSelector>
  )
}
