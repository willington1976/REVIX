import { useState, useEffect } from 'react'
import { getDocs, updateDoc, writeBatch, query, orderBy, serverTimestamp, doc } from 'firebase/firestore'
import { db } from '../firebase'
import { orgsCol, orgDoc, sitesCol, siteDoc } from '../lib/paths'
import { TopBar, AppFooter } from '../components/AppShell'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']

const inp = {
  width:'100%', background:'#111827', border:'1px solid rgba(255,255,255,0.12)',
  color:'#F1F5F9', borderRadius:10, padding:'0 16px', fontSize:14,
  minHeight:48, outline:'none', fontFamily:'Inter,sans-serif', boxSizing:'border-box'
}
const lbl = { fontSize:11, fontWeight:500, color:'#64748B', display:'block',
              marginBottom:8, textTransform:'uppercase', letterSpacing:'0.08em' }
const card = { background:'#1E293B', border:'1px solid rgba(255,255,255,0.10)', borderRadius:12, padding:16 }
const EMPTY = { name:'', nit:'', sector:'Empresa', city:'', siteName:'', siteAddress:'' }

const Field = ({ label, children }) => <div><label style={lbl}>{label}</label>{children}</div>

export default function Organizations() {
  const [orgs, setOrgs] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [sites, setSites] = useState({})        // orgId -> sedes
  const [newSite, setNewSite] = useState({ name:'', address:'' })
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const load = async () => {
    try {
      const snap = await getDocs(query(orgsCol(), orderBy('createdAt', 'desc')))
      setOrgs(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch (err) { console.error(err) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const loadSites = async (orgId) => {
    const snap = await getDocs(sitesCol(orgId))
    setSites(p => ({ ...p, [orgId]: snap.docs.map(d => ({ id: d.id, ...d.data() })) }))
  }

  const toggleOrg = (orgId) => {
    if (openId === orgId) { setOpenId(null); return }
    setOpenId(orgId); setNewSite({ name:'', address:'' })
    loadSites(orgId)
  }

  const handleCreate = async () => {
    if (!form.name.trim() || !form.nit.trim() || !form.siteName.trim()) {
      alert('Nombre, NIT y nombre de la primera sede son obligatorios'); return
    }
    setSaving(true)
    try {
      const ref = doc(orgsCol())              // id automático
      const batch = writeBatch(db)
      batch.set(ref, {
        name: form.name.trim(), nit: form.nit.trim(), sector: form.sector,
        city: form.city.trim(), active: true, createdAt: serverTimestamp(),
      })
      batch.set(siteDoc(ref.id, 'principal'), {
        name: form.siteName.trim(), address: form.siteAddress.trim(), active: true,
      })
      await batch.commit()
      setForm(EMPTY); setShowForm(false)
      await load()
    } catch (err) { alert('Error al crear la organización: ' + err.message) } finally { setSaving(false) }
  }

  const handleAddSite = async (orgId) => {
    if (!newSite.name.trim()) { alert('Escribe el nombre de la sede'); return }
    try {
      const batch = writeBatch(db)
      batch.set(doc(sitesCol(orgId)), { name: newSite.name.trim(), address: newSite.address.trim(), active: true })
      await batch.commit()
      setNewSite({ name:'', address:'' })
      await loadSites(orgId)
    } catch (err) { alert('Error al crear la sede: ' + err.message) }
  }

  const toggleActive = async (o) => {
    try {
      await updateDoc(orgDoc(o.id), { active: o.active === false })
      await load()
    } catch (err) { alert('Error: ' + err.message) }
  }

  return (
    <div style={{minHeight:'100vh', background:'#111827', paddingBottom:80}}>
      <TopBar title="Organizaciones" back
        right={
          <button onClick={()=>setShowForm(s=>!s)}
            style={{width:36,height:36,borderRadius:8,border:'none',background:'#15803D',
                    color:'white',fontSize:20,cursor:'pointer'}}>
            {showForm ? '×' : '+'}
          </button>
        }/>

      <div style={{padding:'16px', display:'flex', flexDirection:'column', gap:12}}>
        {showForm && (
          <div style={{...card, display:'flex', flexDirection:'column', gap:14}}>
            <p style={{...lbl, margin:0, color:'#94A3B8'}}>Nueva organización</p>
            <Field label="Nombre *"><input value={form.name} onChange={e=>set('name',e.target.value)} style={inp}/></Field>
            <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
              <Field label="NIT *"><input value={form.nit} onChange={e=>set('nit',e.target.value)} placeholder="900.123.456-7" style={inp}/></Field>
              <Field label="Ciudad"><input value={form.city} onChange={e=>set('city',e.target.value)} style={inp}/></Field>
            </div>
            <Field label="Sector">
              <select value={form.sector} onChange={e=>set('sector',e.target.value)} style={{...inp,cursor:'pointer'}}>
                {SECTORS.map(s=><option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <p style={{...lbl, margin:'4px 0 0', color:'#94A3B8'}}>Primera sede</p>
            <Field label="Nombre de la sede *"><input value={form.siteName} onChange={e=>set('siteName',e.target.value)} placeholder="Sede principal" style={inp}/></Field>
            <Field label="Dirección"><input value={form.siteAddress} onChange={e=>set('siteAddress',e.target.value)} style={inp}/></Field>
            <button onClick={handleCreate} disabled={saving}
              style={{minHeight:52,borderRadius:10,border:'none',background:'#15803D',color:'white',
                      fontWeight:600,fontSize:15,cursor:'pointer',opacity:saving?0.7:1}}>
              {saving ? 'Creando...' : 'Crear organización'}
            </button>
          </div>
        )}

        {loading ? (
          [1,2,3].map(i=><div key={i} className="skeleton" style={{height:72,borderRadius:12}}/>)
        ) : orgs.length === 0 ? (
          <p style={{textAlign:'center', color:'#475569', fontSize:14, padding:'48px 0'}}>Aún no hay organizaciones</p>
        ) : orgs.map(o => (
          <div key={o.id} style={{...card, opacity:o.active===false?0.55:1}}>
            <button onClick={()=>toggleOrg(o.id)}
              style={{width:'100%',background:'none',border:'none',padding:0,textAlign:'left',cursor:'pointer'}}>
              <p style={{fontSize:15,fontWeight:600,color:'#F1F5F9',margin:0}}>{o.name}</p>
              <p style={{fontSize:12,color:'#64748B',margin:'3px 0 0',fontFamily:'JetBrains Mono,monospace'}}>
                NIT {o.nit} · {o.sector}{o.city ? ` · ${o.city}` : ''}{o.active===false ? ' · INACTIVA' : ''}
              </p>
            </button>

            {openId === o.id && (
              <div style={{marginTop:12, paddingTop:12, borderTop:'1px solid rgba(255,255,255,0.06)', display:'flex', flexDirection:'column', gap:8}}>
                <p style={{...lbl, margin:0}}>Sedes</p>
                {(sites[o.id] || []).map(s => (
                  <div key={s.id} style={{fontSize:13,color:'#CBD5E1'}}>
                    {s.name}{s.address ? <span style={{color:'#64748B'}}> · {s.address}</span> : null}
                    {s.active===false && <span style={{color:'#F87171'}}> · inactiva</span>}
                  </div>
                ))}
                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr auto', gap:8, marginTop:4}}>
                  <input value={newSite.name} onChange={e=>setNewSite(p=>({...p,name:e.target.value}))} placeholder="Nueva sede" style={{...inp,minHeight:44}}/>
                  <input value={newSite.address} onChange={e=>setNewSite(p=>({...p,address:e.target.value}))} placeholder="Dirección" style={{...inp,minHeight:44}}/>
                  <button onClick={()=>handleAddSite(o.id)}
                    style={{minHeight:44,padding:'0 14px',borderRadius:10,border:'none',background:'#1D6FE8',color:'white',fontWeight:600,cursor:'pointer'}}>+</button>
                </div>
                <button onClick={()=>toggleActive(o)}
                  style={{marginTop:6,minHeight:40,borderRadius:10,border:'1px solid rgba(255,255,255,0.12)',
                          background:'transparent',color:'#94A3B8',fontSize:13,cursor:'pointer'}}>
                  {o.active===false ? 'Reactivar organización' : 'Desactivar organización'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <AppFooter/>
    </div>
  )
}
