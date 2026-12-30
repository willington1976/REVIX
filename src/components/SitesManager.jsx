import { useState, useEffect } from 'react'
import { closeRow, vibrate, ERROR_PULSE } from '../lib/motion'
import { getDocs, addDoc, updateDoc, deleteDoc, getCountFromServer, query, where } from 'firebase/firestore'
import { sitesCol, siteDoc, extinguishersCol, reportsCol } from '../lib/paths'
import { ZONES } from '../utils/zones'
import { OTHER } from '../utils/otherOption'
import { plural } from '../utils/plural'
import { ActionButton, ConfirmSheet, ErrorNote, FieldError, Icon, Num, PlatePicture, inputCls, labelCls, typed } from './ui'
import { errorText } from '../lib/errorText'
import { freeText, matchKey, properName } from '../utils/normalize'

const SUGGESTED_ZONES = ZONES.filter(z => z !== OTHER)

// Edición de una sede: nombre, dirección y zonas (ubicaciones dentro de la sede).
function SiteCard({ orgId, site, siteCount, activeCount, onChanged }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(site.name || '')
  const [address, setAddress] = useState(site.address || '')
  const [zones, setZones] = useState(site.zones || [])
  const [newZone, setNewZone] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [inUse, setInUse] = useState(null) // { extinguishers, reports }: la sede no se puede eliminar
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)
  const [zoneToRemove, setZoneToRemove] = useState(null) // índice
  const [checking, setChecking] = useState(false)
  const isActive = site.active !== false

  const addZone = () => {
    const z = properName(newZone)
    setErrors({})
    if (!z) return
    if (zones.some(x => matchKey(x) === matchKey(z))) { setErrors({ newZone: 'Esa zona ya existe' }); return }
    setZones(p => [...p, z]); setNewZone('')
  }
  const renameZone = (i, v) => setZones(p => p.map((z, j) => (j === i ? v : z)))
  const removeZone = (i) => setZones(p => p.filter((_, j) => j !== i))

  const save = async () => {
    setErrors({})
    if (!name.trim()) { setErrors({ name: 'La sede necesita un nombre' }); return }
    // Vaciar el texto no quita la zona: para quitarla está su botón, que confirma.
    if (zones.some(z => !z.trim())) { setErrors({ zones: 'Hay una zona sin nombre: escríbelo o quítala con su botón' }); return }
    const clean = zones.map(properName)
    if (new Set(clean.map(matchKey)).size !== clean.length) { setErrors({ zones: 'Hay zonas repetidas' }); return }
    setSaving(true)
    try {
      const data = { name: properName(name), address: freeText(address) }
      await updateDoc(siteDoc(orgId, site.id), { ...data, zones: clean })
      setName(data.name); setAddress(data.address); setZones(clean)
      await onChanged()
    } catch (err) { vibrate(ERROR_PULSE); setErrors({ action: 'Error al guardar la sede: ' + errorText(err) }) } finally { setSaving(false) }
  }

  const setActive = async (active) => {
    await updateDoc(siteDoc(orgId, site.id), { active })
    setConfirmOff(false); setInUse(null)
    await onChanged()
  }
  // Activar es directo; desactivar se confirma.
  const toggleActive = async () => {
    setErrors({})
    if (isActive) {
      if (activeCount <= 1) setErrors({ action: 'La organización necesita al menos una sede activa' })
      else setConfirmOff(true)
      return
    }
    try { await setActive(true) }
    catch (err) { setErrors({ action: 'Error: ' + errorText(err) }) }
  }

  // "Vacía" se comprueba aquí: las reglas de Firestore no pueden contar documentos.
  // getCountFromServer exige conexión; así la caché local nunca hace pasar por vacía una sede.
  const askDelete = async () => {
    setErrors({}); setInUse(null)
    if (siteCount <= 1) { setErrors({ action: 'No se puede eliminar la última sede de la organización' }); return }
    if (site.id === 'principal') { setErrors({ action: 'La sede principal no se puede eliminar' }); return } // se crea con la organización
    if (isActive && activeCount <= 1) { setErrors({ action: 'La organización necesita al menos una sede activa' }); return }
    setChecking(true)
    try {
      const [extinguishers, reports] = await Promise.all([extinguishersCol(orgId), reportsCol(orgId)]
        .map(async col => (await getCountFromServer(query(col, where('siteId', '==', site.id)))).data().count))
      if (extinguishers || reports) setInUse({ extinguishers, reports })
      else setConfirmDelete(true)
    } catch (err) { setErrors({ action: 'No se pudo revisar la sede (se necesita conexión): ' + errorText(err) }) }
    finally { setChecking(false) }
  }
  const remove = async () => {
    await deleteDoc(siteDoc(orgId, site.id))
    setConfirmDelete(false)
    await onChanged()
  }

  return (
    <div className={`card ${isActive ? '' : 'bg-page'}`}>
      <button onClick={()=>setOpen(o=>!o)} aria-expanded={open}
        className="w-full min-h-14 px-3.5 py-2 flex items-center gap-2.5 text-left">
        <Icon name="down" size={20} className={`transition-transform ${open ? '' : '-rotate-90'}`} />
        <span className="flex-1 min-w-0">
          <span className="block font-title text-[16px] leading-tight">{site.name}</span>
          {site.address && <span className="block text-[14px] text-ink-2 truncate">{site.address}</span>}
        </span>
        <span className="flex flex-col items-end text-[13px] gap-0.5">
          <span className="inline-flex items-center gap-1"><PlatePicture status={isActive ? 'ok' : 'exp'} className="size-4" /><span className="sentence">{isActive ? 'activa' : 'inactiva'}</span></span>
          <span className="text-ink-2"><Num>{`${(site.zones||[]).length} ${plural((site.zones||[]).length, 'zona', 'zonas')}`}</Num></span>
        </span>
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-3 flex flex-col gap-3.5 border-t border-line">
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <div><label className={labelCls}>Nombre</label><input {...typed.text} value={name} onChange={e=>setName(e.target.value)} className={inputCls}/><FieldError>{errors.name}</FieldError></div>
            <div><label className={labelCls}>Dirección</label><input {...typed.text} value={address} onChange={e=>setAddress(e.target.value)} className={inputCls}/></div>
          </div>

          <div>
            <label className={labelCls}>Zonas de la sede</label>
            {zones.length === 0 && (
              <p className="text-[14px] text-ink-2 mb-2">
                Sin zonas: al registrar extintores la zona se escribe como texto libre.
              </p>
            )}
            <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2">
              {zones.map((z, i) => (
                <div key={i} data-zone={`${site.id}:${i}`} className="flex gap-2">
                  <input {...typed.text} value={z} onChange={e=>renameZone(i, e.target.value)} aria-label={`Zona ${i+1}`} className={inputCls}/>
                  <button onClick={()=>setZoneToRemove(i)} aria-label="Eliminar zona"
                    className="size-12 shrink-0 flex items-center justify-center bg-surface border border-red text-red rounded-md">
                    <Icon name="trash" size={20} />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input {...typed.text} value={newZone} onChange={e=>setNewZone(e.target.value)} placeholder="Nueva zona" aria-label="Nueva zona"
                  onKeyDown={e=>{ if (e.key==='Enter') addZone() }} className={inputCls}/>
                <button onClick={addZone} aria-label="Agregar zona"
                  className="size-12 shrink-0 flex items-center justify-center btn-primary pressable rounded-md">
                  <Icon name="plus" />
                </button>
              </div>
            </div>
            <FieldError>{errors.newZone || errors.zones}</FieldError>
            {zones.length === 0 && (
              <ActionButton variant="secondary" onClick={()=>setZones(SUGGESTED_ZONES)} className="mt-2.5">
                Cargar zonas sugeridas
              </ActionButton>
            )}
            <p className="text-[14px] text-ink-2 mt-2.5">
              Renombrar o eliminar una zona no cambia los extintores ya registrados; solo afecta las nuevas selecciones.
            </p>
          </div>

          <ErrorNote>{errors.action}</ErrorNote>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <ActionButton variant={isActive ? 'danger' : 'secondary'} onClick={toggleActive}>{isActive ? 'Desactivar sede' : 'Activar sede'}</ActionButton>
            <ActionButton variant="primary" onClick={save} disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar sede'}
            </ActionButton>
          </div>

          {inUse && (
            <div className="flex flex-col gap-2">
              <ErrorNote>{inUse.extinguishers
                ? `Esta sede tiene ${inUse.extinguishers} ${plural(inUse.extinguishers, 'extintor', 'extintores')}. ${plural(inUse.extinguishers, 'Muévelo o elimínalo', 'Muévelos o elimínalos')} definitivamente antes de eliminar la sede`
                : `Esta sede tiene ${inUse.reports} ${plural(inUse.reports, 'informe', 'informes')}: no se puede eliminar. Desactívala.`}</ErrorNote>
              {isActive && <ActionButton variant="danger" onClick={toggleActive}>Desactivar sede</ActionButton>}
            </div>
          )}
          <ActionButton variant="secondary" icon="trash" className="!text-red" onClick={askDelete} disabled={checking}>
            {checking ? 'Revisando...' : 'Eliminar sede'}
          </ActionButton>
        </div>
      )}

      {zoneToRemove !== null && (
        <ConfirmSheet title={`¿Quitar la zona ${zones[zoneToRemove]}?`} confirmLabel="Quitar zona"
          onConfirm={()=>{ const i = zoneToRemove; setZoneToRemove(null); closeRow(document.querySelector(`[data-zone="${site.id}:${i}"]`), () => removeZone(i)) }} onCancel={()=>setZoneToRemove(null)}>
          <p>Deja de ofrecerse al guardar la sede. Los extintores ya registrados no cambian.</p>
        </ConfirmSheet>
      )}

      {confirmOff && (
        <ConfirmSheet title={`¿Desactivar la sede ${site.name}?`} confirmLabel="Desactivar"
          onConfirm={()=>setActive(false)} onCancel={()=>setConfirmOff(false)}>
          <p>Deja de aparecer al registrar e inspeccionar. Sus datos se conservan y puedes activarla de nuevo.</p>
        </ConfirmSheet>
      )}

      {confirmDelete && (
        <ConfirmSheet title={`¿Eliminar la sede ${site.name}?`} confirmLabel="Eliminar sede"
          requireText={site.name} requireLabel="Escribe el nombre de la sede"
          onConfirm={remove} onCancel={()=>setConfirmDelete(false)}>
          <p>No tiene extintores ni informes. Se elimina con sus zonas y no se puede deshacer.</p>
        </ConfirmSheet>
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
      await addDoc(sitesCol(orgId), { name: properName(newSite.name), address: freeText(newSite.address), active: true, zones: [] })
      setNewSite({ name: '', address: '' })
      await changed()
    } catch (err) { vibrate(ERROR_PULSE); setCreateError('Error al crear la sede: ' + errorText(err)) }
  }

  if (!sites) return <p className="text-ink-2" role="status">Cargando sedes...</p>
  const activeCount = sites.filter(s => s.active !== false).length

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="font-title text-[18px] leading-tight pb-2 border-b border-border">Sedes</h3>
      {sites.map(s => <SiteCard key={s.id} orgId={orgId} site={s} siteCount={sites.length} activeCount={activeCount} onChanged={changed}/>)}
      <div className="flex flex-col min-[480px]:flex-row gap-2 mt-1">
        <input {...typed.text} value={newSite.name} onChange={e=>setNewSite(p=>({...p,name:e.target.value}))} placeholder="Nueva sede" aria-label="Nueva sede" className={inputCls}/>
        <input {...typed.text} value={newSite.address} onChange={e=>setNewSite(p=>({...p,address:e.target.value}))} placeholder="Dirección" aria-label="Dirección de la nueva sede" className={inputCls}/>
        <button onClick={create} aria-label="Agregar sede"
          className="h-12 min-[480px]:size-12 shrink-0 flex items-center justify-center btn-primary pressable rounded-md">
          <Icon name="plus" />
        </button>
      </div>
      <div><FieldError>{nameError}</FieldError></div>
      <ErrorNote>{createError}</ErrorNote>
    </div>
  )
}
