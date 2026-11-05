// Selector de sede. No se renderiza si la organización tiene una sola sede.
export default function SiteSelect({ sites, value, onChange, allowAll = false, label = 'Sede', style }) {
  if (!sites || sites.length <= 1) return null
  return (
    <div>
      {label && (
        <label style={{fontSize:11,fontWeight:500,color:'#64748B',display:'block',marginBottom:8,
                       textTransform:'uppercase',letterSpacing:'0.08em'}}>{label}</label>
      )}
      <select value={value} onChange={e=>onChange(e.target.value)}
        style={{width:'100%',background:'#111827',border:'1px solid rgba(255,255,255,0.12)',color:'#F1F5F9',
                borderRadius:10,padding:'0 16px',fontSize:14,minHeight:44,outline:'none',cursor:'pointer',
                fontFamily:'Inter,sans-serif',boxSizing:'border-box',...style}}>
        {allowAll ? <option value="">Todas las sedes</option> : <option value="">Selecciona sede</option>}
        {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </div>
  )
}
