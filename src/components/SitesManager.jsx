import { useState, useEffect } from 'react'
import { getDocs, addDoc, updateDoc } from 'firebase/firestore'
import { sitesCol, siteDoc } from '../lib/paths'
import { ZONES } from '../utils/extinguisherTypes'
import { OTHER } from '../utils/otherOption'
import { plural } from '../utils/plural'
import { ActionButton, ErrorNote, FieldError, Icon, Num, PlatePicture, inputCls, labelCls } from './ui'
import { errorText } from '../lib/errorText'

const SUGGESTED_ZONES = ZONES.filter(z => z !== OTHER)

// Edición de una sede: nombre, dirección y zonas (ubicaciones dentro de la sede).
function SiteCard({ orgId, site, activeCount, onChanged }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(site.name || '')
  const [address, setAddress] = useState(site.address || '')
  const [zones, setZones] = useState(site.zones || [])
  const [newZone, setNewZone] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const isActive = site.active !== false

  const addZone = () => {
    const z = newZone.trim()
    setErrors({})
    if (!z) return
    if (zones.some(x => x.toLowerCase() === z.toLowerCase())) { setErrors({ newZone: 'Esa zona ya existe' }); return }
    setZones(p => [...p, z]); setNewZone('')
  }
  const renameZone = (i, v) => setZones(p => p.map((z, j) => (j === i ? v : z)))
  const removeZone = (i) => setZones(p => p.filter((_, j) => j !== i))

  const save = async () => {
    setErrors({})
    if (!name.trim()) { setErrors({ name: 'La sede necesita un nombre' }); return }
    const clean = zones.map(z => z.trim()).filter(Boolean)
    if (new Set(clean.map(z => z.toLowerCase())).size !== clean.length) { setErrors({ zones: 'Hay zonas repetidas' }); return }
    setSaving(true)
    try {
      await updateDoc(siteDoc(orgId, site.id), { name: name.trim(), address: address.trim(), zones: clean })
      setZones(clean)
      await onChanged()
    } catch (err) { setErrors({ action: 'Error al guardar la sede: ' + errorText(err) }) } finally { setSaving(false) }
  }

  const toggleActive = async () => {
    setErrors({})
    if (isActive && activeCount <= 1) { setErrors({ action: 'La organización necesita al menos una sede activa' }); return }
    try {
      await updateDoc(siteDoc(orgId, site.id), { active: !isActive })
      await onChanged()
    } catch (err) { setErrors({ action: 'Error: ' + errorText(err) }) }
  }

  return (
    <div className={`bg-paper border-2 border-ink rounded-md ${isActive ? '' : 'opacity-70'}`}>
      <button onClick={()=>setOpen(o=>!o)} aria-expanded={open}
        className="w-full min-h-14 px-3.5 py-2 flex items-center gap-2.5 text-left">
        <Icon name="down" className={`transition-transform ${open ? '' : '-rotate-90'}`} />
        <span className="flex-1 min-w-0">
          <span className="block font-cond font-bold text-[20px] leading-tight">{site.name}</span>
          {site.address && <span className="block text-[14px] text-ink-2 truncate">{site.address}</span>}
        </span>
        <span className="flex flex-col items-end text-[13px] font-bold gap-0.5">
          <span className="inline-flex items-center gap-1"><PlatePicture status={isActive ? 'ok' : 'exp'} className="size-4" />{isActive ? 'activa' : 'inactiva'}</span>
          <span className="text-ink-2 font-normal"><Num>{`${(site.zones||[]).length} ${plural((site.zones||[]).length, 'zona', 'zonas')}`}</Num></span>
        </span>
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-1 flex flex-col gap-3.5 border-t border-rule">
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <div><label className={labelCls}>Nombre</label><input value={name} onChange={e=>setName(e.target.value)} className={inputCls}/><FieldError>{errors.name}</FieldError></div>
            <div><label className={labelCls}>Dirección</label><input value={address} onChange={e=>setAddress(e.target.value)} className={inputCls}/></div>
          </div>

          <div>
            <label className={labelCls}>Zonas de la sede</label>
            {zones.length === 0 && (
              <p className="text-[14px] text-ink-2 mb-2">
                Sin zonas: al registrar extintores la zona se escribe como texto libre.
              </p>
            )}
            <div className="flex flex-col gap-2">
              {zones.map((z, i) => (
                <div key={i} className="flex gap-2">
                  <input value={z} onChange={e=>renameZone(i, e.target.value)} aria-label={`Zona ${i+1}`} className={inputCls}/>
                  <button onClick={()=>removeZone(i)} aria-label="Eliminar zona"
                    className="size-14 shrink-0 flex items-center justify-center border-2 border-red text-red rounded-md">
                    <Icon name="trash" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input value={newZone} onChange={e=>setNewZone(e.target.value)} placeholder="Nueva zona" aria-label="Nueva zona"
                  onKeyDown={e=>{ if (e.key==='Enter') addZone() }} className={inputCls}/>
                <button onClick={addZone} aria-label="Agregar zona"
                  className="size-14 shrink-0 flex items-center justify-center bg-red text-white rounded-md">
                  <Icon name="plus" />
                </button>
              </div>
            </div>
            <FieldError>{errors.newZone || errors.zones}</FieldError>
            {zones.length === 0 && (
              <ActionButton variant="secondary" onClick={()=>setZones(SUGGESTED_ZONES)} className="mt-2.5 !text-[17px]">
                Cargar zonas sugeridas
              </ActionButton>
            )}
            <p className="text-[14px] text-ink-2 mt-2.5">
              Renombrar o eliminar una zona no cambia los extintores ya registrados; solo afecta las nuevas selecciones.
            </p>
          </div>

          <ErrorNote>{errors.action}</ErrorNote>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <ActionButton variant="secondary" onClick={toggleActive} className="!text-[17px]">{isActive ? 'Desactivar sede' : 'Activar sede'}</ActionButton>
            <ActionButton variant="primary" onClick={save} disabled={saving} className="!text-[17px]">
              {saving ? 'Guardando...' : 'Guardar sede'}
            </ActionButton>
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
  const [nameError, setNameError] = useState('')
  const [createError, setCreateError] = useState('')

  const load = async () => {
    const snap = await getDocs(sitesCol(orgId))
    setSites(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')))
  }
  useEffect(() => { load().catch(console.error) }, [orgId])  // eslint-disable-line react-hooks/exhaustive-deps

  const changed = async () => { await load(); onChanged?.() }

  const create = async () => {
    setNameError(''); setCreateError('')
    if (!newSite.name.trim()) { setNameError('Escribe el nombre de la sede'); return }
    try {
      await addDoc(sitesCol(orgId), { name: newSite.name.trim(), address: newSite.address.trim(), active: true, zones: [] })
      setNewSite({ name: '', address: '' })
      await changed()
    } catch (err) { setCreateError('Error al crear la sede: ' + errorText(err)) }
  }

  if (!sites) return <p className="text-[16px] text-ink-2" role="status">Cargando sedes...</p>
  const activeCount = sites.filter(s => s.active !== false).length

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="font-cond font-bold text-[22px] leading-tight pb-1 border-b-2 border-ink">Sedes</h3>
      {sites.map(s => <SiteCard key={s.id} orgId={orgId} site={s} activeCount={activeCount} onChanged={changed}/>)}
      <div className="flex flex-col min-[480px]:flex-row gap-2 mt-1">
        <input value={newSite.name} onChange={e=>setNewSite(p=>({...p,name:e.target.value}))} placeholder="Nueva sede" aria-label="Nueva sede" className={inputCls}/>
        <input value={newSite.address} onChange={e=>setNewSite(p=>({...p,address:e.target.value}))} placeholder="Dirección" aria-label="Dirección de la nueva sede" className={inputCls}/>
        <button onClick={create} aria-label="Agregar sede"
          className="h-14 min-[480px]:size-14 shrink-0 flex items-center justify-center bg-red text-white rounded-md">
          <Icon name="plus" />
        </button>
      </div>
      <FieldError>{nameError}</FieldError>
      <ErrorNote>{createError}</ErrorNote>
    </div>
  )
}
