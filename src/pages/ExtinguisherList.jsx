import { useState, useEffect } from 'react'
import { getDocs, query, orderBy } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { worstStatus, LEVEL_LABEL } from '../utils/expiry'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { TopBar, AppFooter } from '../components/AppShell'

const LEVEL_STYLE = {
  vencido:     {color:'#FCA5A5', bg:'#450A0A'},
  critico:     {color:'#FCD34D', bg:'#3B2000'},
  advertencia: {color:'#FCD34D', bg:'#1C1A07'},
  ok:          {color:'#6EE7B7', bg:'#022C22'},
  none:        {color:'#475569', bg:'#1E293B'},
}
function statusBadge(ext) {
  const w = worstStatus(ext)
  const showDetail = w.level==='vencido'||w.level==='critico'||w.level==='advertencia'
  return {level:w.level, label:LEVEL_LABEL[w.level], ...LEVEL_STYLE[w.level], detail:showDetail?w.label:''}
}

const FILTER_TABS = [
  {v:'all',      l:'Todos'},
  {v:'ok',       l:'Al día'},
  {v:'warning',  l:'Por vencer'},
  {v:'expired',  l:'Vencidos'},
]

export default function ExtinguisherList() {
  const { profile, orgId, readOnly } = useAuth()
  const navigate = useNavigate()
  const isInspector = profile?.role === 'inspector'
  const sel = useSiteSelection()
  const [extinguishers, setExtinguishers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    getDocs(query(extinguishersCol(orgId),orderBy('createdAt','desc')))
      .then(snap=>{setExtinguishers(snap.docs.map(d=>({id:d.id,...d.data()}))); setLoading(false)})
  }, [orgId])

  const filtered = extinguishers.filter(sel.matches).filter(e => {
    const q = search.toLowerCase()
    const match = e.serial?.toLowerCase().includes(q)||e.zone?.toLowerCase().includes(q)||e.type?.toLowerCase().includes(q)
    if (!match) return false
    if (filter==='all') return true
    const b = statusBadge(e)
    if (filter==='expired') return b.level==='vencido'
    if (filter==='warning') return b.level==='critico'||b.level==='advertencia'
    if (filter==='ok')      return b.level==='ok'||b.level==='none'
    return true
  })

  const expired = extinguishers.filter(e=>statusBadge(e).level==='vencido').length
  const warning = extinguishers.filter(e=>['critico','advertencia'].includes(statusBadge(e).level)).length

  return (
    <div style={{minHeight:'100vh', background:'#111827', paddingBottom:80}}>
      <TopBar title="Inventario de Extintores" back
        right={!isInspector && !readOnly && (
          <button onClick={()=>navigate('/extinguishers/new')}
            style={{width:36,height:36,borderRadius:8,border:'none',background:'#15803D',
                    color:'white',fontSize:20,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}>
            +
          </button>
        )}
      />

      {/* Summary strip */}
      <div style={{padding:'12px 16px', display:'flex', gap:8}}>
        <div style={{flex:1, background:'#1E293B', border:'1px solid rgba(255,255,255,0.10)',
                     borderRadius:10, padding:'10px 14px'}}>
          <p style={{fontFamily:'JetBrains Mono,monospace', fontSize:22, fontWeight:700,
                     color:'#F1F5F9', margin:0}}>{extinguishers.length}</p>
          <p style={{fontSize:11, color:'#475569', margin:'2px 0 0', textTransform:'uppercase', letterSpacing:'0.06em'}}>Registrados</p>
        </div>
        {expired>0 && (
          <div style={{flex:1, background:'#450A0A', border:'1px solid rgba(220,38,38,0.2)',
                       borderRadius:10, padding:'10px 14px'}}>
            <p style={{fontFamily:'JetBrains Mono,monospace', fontSize:22, fontWeight:700,
                       color:'#FCA5A5', margin:0}}>{expired}</p>
            <p style={{fontSize:11, color:'#7F1D1D', margin:'2px 0 0', textTransform:'uppercase', letterSpacing:'0.06em'}}>Vencidos</p>
          </div>
        )}
        {warning>0 && (
          <div style={{flex:1, background:'#3B2000', border:'1px solid rgba(180,83,9,0.2)',
                       borderRadius:10, padding:'10px 14px'}}>
            <p style={{fontFamily:'JetBrains Mono,monospace', fontSize:22, fontWeight:700,
                       color:'#FCD34D', margin:0}}>{warning}</p>
            <p style={{fontSize:11, color:'#78350F', margin:'2px 0 0', textTransform:'uppercase', letterSpacing:'0.06em'}}>Por vencer</p>
          </div>
        )}
        {isInspector && (
          <div style={{display:'flex', alignItems:'center', padding:'0 12px',
                       background:'#0F172A', border:'1px solid rgba(255,255,255,0.10)',
                       borderRadius:10}}>
            <span style={{fontSize:11, color:'#334155', fontFamily:'JetBrains Mono,monospace',
                           textTransform:'uppercase', letterSpacing:'0.06em', whiteSpace:'nowrap'}}>
              Lectura
            </span>
          </div>
        )}
      </div>

      {sel.multiple && (
        <div style={{padding:'0 16px 8px'}}>
          <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} allowAll label=""/>
        </div>
      )}

      {/* Search */}
      <div style={{padding:'0 16px 8px'}}>
        <div style={{position:'relative'}}>
          <svg style={{position:'absolute', left:14, top:'50%', transform:'translateY(-50%)', color:'#334155'}}
               width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Buscar serial, zona, tipo..."
            style={{width:'100%', background:'#1E293B', border:'1px solid rgba(255,255,255,0.10)',
                    color:'#F1F5F9', borderRadius:10, padding:'0 16px 0 40px', fontSize:14,
                    minHeight:44, outline:'none', fontFamily:'Inter,sans-serif', boxSizing:'border-box'}}/>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{padding:'0 16px 12px', display:'flex', gap:6, overflowX:'auto'}}>
        {FILTER_TABS.map(t=>(
          <button key={t.v} onClick={()=>setFilter(t.v)}
            style={{flexShrink:0, padding:'6px 14px', borderRadius:20, fontSize:12, fontWeight:500,
                    cursor:'pointer', fontFamily:'Inter,sans-serif', transition:'all .15s',
                    background: filter===t.v?'#1D6FE8':'rgba(255,255,255,0.04)',
                    border: `1px solid ${filter===t.v?'#1D6FE8':'rgba(255,255,255,0.10)'}`,
                    color: filter===t.v?'white':'#64748B'}}>
            {t.l}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div style={{padding:'0 16px', display:'flex', flexDirection:'column', gap:6}}>
          {[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:80,borderRadius:12}}/>)}
        </div>
      ) : (
        <div style={{padding:'0 16px', display:'flex', flexDirection:'column', gap:4}}>
          {filtered.map(ext => {
            const badge = statusBadge(ext)
            const accentColor = badge.level==='ok'?'#15803D':badge.level==='vencido'?'#DC2626':'#B45309'
            return (
              <div key={ext.id}
                onClick={()=>!isInspector&&navigate(`/extinguishers/${ext.id}`)}
                style={{background:'#1E293B', border:'1px solid rgba(255,255,255,0.10)',
                        borderRadius:12, borderLeft:`3px solid ${accentColor}`,
                        padding:'14px 16px', cursor:isInspector?'default':'pointer',
                        display:'flex', alignItems:'flex-start', gap:12}}>
                <div style={{flex:1, minWidth:0}}>
                  <div style={{display:'flex', alignItems:'baseline', gap:8, marginBottom:3}}>
                    <span style={{fontFamily:'JetBrains Mono,monospace', fontSize:18, fontWeight:700,
                                  color:'#F1F5F9', letterSpacing:'-0.01em'}}>{ext.serial}</span>
                    {ext.placa && <span style={{fontSize:11, color:'#334155',
                                                fontFamily:'JetBrains Mono,monospace'}}>#{ext.placa}</span>}
                  </div>
                  <p style={{fontSize:11, color:'#64748B', margin:'0 0 2px',
                             textTransform:'uppercase', letterSpacing:'0.06em'}}>{ext.zone}</p>
                  <p style={{fontSize:12, color:'#475569', margin:0,
                             overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{ext.exactLocation}</p>
                  <p style={{fontSize:11, color:'#334155', margin:'4px 0 0',
                             fontFamily:'JetBrains Mono,monospace'}}>{ext.type?.split(' ')[0]} · {ext.capacity} {ext.capacityUnit}</p>
                </div>
                <div style={{textAlign:'right', flexShrink:0}}>
                  <span style={{fontSize:10, fontWeight:700, padding:'3px 8px', borderRadius:5,
                                background:badge.bg, color:badge.color, display:'block',
                                fontFamily:'JetBrains Mono,monospace'}}>
                    {badge.label}
                  </span>
                  {badge.detail && <p style={{fontSize:10, color:badge.color, margin:'3px 0 0',
                                              fontFamily:'JetBrains Mono,monospace'}}>{badge.detail}</p>}
                  {ext.expiryDate && <p style={{fontSize:10, color:'#334155', margin:'3px 0 0',
                                                fontFamily:'JetBrains Mono,monospace'}}>{ext.expiryDate}</p>}
                </div>
              </div>
            )
          })}
          {filtered.length===0 && (
            <div style={{textAlign:'center', padding:'48px 0'}}>
              <p style={{fontSize:14, color:'#334155', margin:0}}>Sin resultados</p>
              <p style={{fontSize:12, color:'#1E293B', margin:'6px 0 0'}}>Intenta con otro término</p>
            </div>
          )}
        </div>
      )}
      <AppFooter/>
    </div>
  )
}
