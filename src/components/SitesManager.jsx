import { useState, useEffect } from 'react'
import { getDocs, addDoc, updateDoc } from 'firebase/firestore'
import { sitesCol, siteDoc } from '../lib/paths'
import { ZONES } from '../utils/extinguisherTypes'
import { OTHER } from '../utils/otherOption'
import { inp, lbl, card, btnPrimary, btnGhost } from '../lib/formStyles'

const SUGGESTED_ZONES = ZONES.filter(z => z !== OTHER)

// Edición de una sede: nombre, dirección y zonas (ubicaciones dentro de la sede).
function SiteCard({ orgId, site, activeCount, onChanged }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(site.name || '')
  const [address, setAddress] = useState(site.address || '')
  const [zones, setZones] = useState(site.zones || [])
  const [newZone, setNewZone] = useState('')
  const [saving, setSaving] = useState(false)
  const isActive = site.active !== false

  const addZone = () => {
    const z = newZone.trim()
    if (!z) return
    if (zones.some(x => x.toLowerCase() === z.toLowerCase())) { alert('Esa zona ya existe'); return }
    setZones(p => [...p, z]); setNewZone('')
  }
  const renameZone = (i, v) => setZones(p => p.map((z, j) => (j === i ? v : z)))
  const removeZone = (i) => setZones(p => p.filter((_, j) => j !== i))

  const save = async () => {
    if (!name.trim()) { alert('La sede necesita un nombre'); return }
    const clean = zones.map(z => z.trim()).filter(Boolean)
    if (new Set(clean.map(z => z.toLowerCase())).size !== clean.length) { alert('Hay zonas repetidas'); return }
    setSaving(true)
    try {
      await updateDoc(siteDoc(orgId, site.id), { name: name.trim(), address: address.trim(), zones: clean })
      setZones(clean)
      await onChanged()
    } catch (err) { alert('Error al guardar la sede: ' + err.message) } finally { setSaving(false) }
  }

  const toggleActive = async () => {
    if (isActive && activeCount <= 1) { alert('La organización necesita al menos una sede activa'); return }
    try {
      await updateDoc(siteDoc(orgId, site.id), { active: !isActive })
      await onChanged()
    } catch (err) { alert('Error: ' + err.message) }
  }

  return (
    <div style={{...card, padding:12, opacity:isActive?1:0.6, background:'#172033'}}>
      <button onClick={()=>setOpen(o=>!o)}
        style={{width:'100%',background:'none',border:'none',padding:0,textAlign:'left',cursor:'pointer'}}>
        <span style={{fontSize:14,fontWeight:600,color:'#F1F5F9'}}>{site.name}</span>
        <span style={{fontSize:12,color:'#64748B'}}>{site.address ? ` · ${site.address}` : ''}</span>
        <span style={{fontSize:11,color:isActive?'#4ADE80':'#F87171',marginLeft:8}}>{isActive ? 'activa' : 'inactiva'}</span>
        <span style={{fontSize:11,color:'#475569',marginLeft:8}}>{(site.zones||[]).length} zonas</span>
      </button>

      {open && (
        <div style={{marginTop:12,display:'flex',flexDirection:'column',gap:12}}>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            <div><label style={lbl}>Nombre</label><input value={name} onChange={e=>setName(e.target.value)} style={inp}/></div>
            <div><label style={lbl}>Dirección</label><input value={address} onChange={e=>setAddress(e.target.value)} style={inp}/></div>
          </div>

          <div>
            <label style={lbl}>Zonas de la sede</label>
            {zones.length === 0 && (
              <p style={{fontSize:12,color:'#64748B',margin:'0 0 8px'}}>
                Sin zonas: al registrar extintores la zona se escribe como texto libre.
              </p>
            )}
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              {zones.map((z, i) => (
                <div key={i} style={{display:'flex',gap:6}}>
                  <input value={z} onChange={e=>renameZone(i, e.target.value)} style={{...inp,minHeight:40}}/>
                  <button onClick={()=>removeZone(i)} aria-label="Eliminar zona"
                    style={{...btnGhost,minHeight:40,padding:'0 12px',color:'#F87171'}}>🗑</button>
                </div>
              ))}
              <div style={{display:'flex',gap:6}}>
                <input value={newZone} onChange={e=>setNewZone(e.target.value)} placeholder="Nueva zona"
                  onKeyDown={e=>{ if (e.key==='Enter') addZone() }} style={{...inp,minHeight:40}}/>
                <button onClick={addZone} style={{...btnPrimary,minHeight:40,padding:'0 14px'}}>+</button>
              </div>
            </div>
            {zones.length === 0 && (
              <button onClick={()=>setZones(SUGGESTED_ZONES)} style={{...btnGhost,marginTop:8,minHeight:36}}>
                Cargar zonas sugeridas
              </button>
            )}
            <p style={{fontSize:11,color:'#475569',margin:'8px 0 0'}}>
              Renombrar o eliminar una zona no cambia los extintores ya registrados; solo afecta las nuevas selecciones.
            </p>
          </div>

          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            <button onClick={toggleActive} style={btnGhost}>{isActive ? 'Desactivar sede' : 'Activar sede'}</button>
            <button onClick={save} disabled={saving} style={{...btnPrimary,minHeight:44,opacity:saving?0.7:1}}>
              {saving ? 'Guardando...' : 'Guardar sede'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Lista, crea, edita y activa/desactiva las sedes de una organización.
export default function SitesManager({ orgId, onChanged }) {
  const [sites, setSites] = useState(null)
  const [newSite, setNewSite] = useState({ name: '', address: '' })

  const load = async () => {
    const snap = await getDocs(sitesCol(orgId))
    setSites(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')))
  }
  useEffect(() => { load().catch(console.error) }, [orgId])  // eslint-disable-line react-hooks/exhaustive-deps

  const changed = async () => { await load(); onChanged?.() }

  const create = async () => {
    if (!newSite.name.trim()) { alert('Escribe el nombre de la sede'); return }
    try {
      await addDoc(sitesCol(orgId), { name: newSite.name.trim(), address: newSite.address.trim(), active: true, zones: [] })
      setNewSite({ name: '', address: '' })
      await changed()
    } catch (err) { alert('Error al crear la sede: ' + err.message) }
  }

  if (!sites) return <div className="skeleton" style={{height:64,borderRadius:12}}/>
  const activeCount = sites.filter(s => s.active !== false).length

  return (
    <div style={{display:'flex',flexDirection:'column',gap:8}}>
      <p style={{...lbl,margin:0}}>Sedes</p>
      {sites.map(s => <SiteCard key={s.id} orgId={orgId} site={s} activeCount={activeCount} onChanged={changed}/>)}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr auto',gap:8,marginTop:4}}>
        <input value={newSite.name} onChange={e=>setNewSite(p=>({...p,name:e.target.value}))} placeholder="Nueva sede" style={{...inp,minHeight:44}}/>
        <input value={newSite.address} onChange={e=>setNewSite(p=>({...p,address:e.target.value}))} placeholder="Dirección" style={{...inp,minHeight:44}}/>
        <button onClick={create} style={{...btnPrimary,minHeight:44,padding:'0 14px'}}>+</button>
      </div>
    </div>
  )
}
