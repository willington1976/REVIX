import { vibrate, ERROR_PULSE } from '../lib/motion'
import { useEffect, useState } from 'react'
import { updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { formatSource, trackTemplateUse } from '../lib/templates'
import { uploadBytes, getDownloadURL } from 'firebase/storage'
import { orgDoc, brandingLogoRef } from '../lib/paths'
import { toast } from '../lib/toast'
import HeaderFields from './HeaderFields'
import { headerData, headerErrors, headerForm, logoError, logoExt } from '../utils/headerForm'
import { ActionButton, ConfirmSheet, ErrorNote, Field, inputCls, typed } from './ui'
import { errorText } from '../lib/errorText'
import { nit as toNit, properName, titleName } from '../utils/normalize'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']

// Datos de la organización y su identidad para el PDF.
// Sector, estado activo, plantilla oficial y código OACI solo los cambia el superadmin (canEditStatus).
// Con plantilla, el encabezado se muestra en solo lectura y el admin tampoco cambia el nombre ni el NIT.
export default function OrgEditor({ org, canEditStatus = false, templates = [], onSaved }) {
  const [form, setForm] = useState({
    name: org.name || '', nit: org.nit || '', city: org.city || '',
    sector: org.sector || 'Empresa', active: org.active !== false,
    ...headerForm(org),
    templateId: org.templateId || '', icaoCode: org.icaoCode || '', stationLeader: org.stationLeader || '',
  })
  const [logoUrl, setLogoUrl] = useState(org.logoUrl || '')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState({})
  const [confirmOff, setConfirmOff] = useState(false)
  const [newLogo, setNewLogo] = useState(null) // archivo pendiente de confirmar
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors({}) }
  const linked = !!form.templateId
  const locked = !canEditStatus && linked  // admin con plantilla: nombre y NIT fijos
  const lockCls = locked ? 'bg-page text-ink-2' : ''
  const sigErrors = linked ? {} : headerErrors(form)

  // El admin no recibe la lista: lee la plantilla de su organización.
  const [ownTemplate, setOwnTemplate] = useState(null)
  useEffect(() => {
    if (canEditStatus || !org.templateId) return
    formatSource(org).then(setOwnTemplate)
      .catch(err => setErrors({ logo: 'No se pudo cargar el formato oficial: ' + errorText(err) }))
  }, [org.templateId])  // eslint-disable-line react-hooks/exhaustive-deps
  const template = canEditStatus ? templates.find(t => t.id === form.templateId) : ownTemplate

  const handleSave = async (confirmed) => {
    const found = {}
    if (!locked && !form.name.trim()) found.name = 'El nombre es obligatorio'
    if (!locked && !form.nit.trim()) found.nit = 'El NIT es obligatorio'
    if (canEditStatus && form.icaoCode && form.icaoCode.length !== 4) found.icaoCode = 'Son 4 letras, por ejemplo SKYP'
    if (found.icaoCode) found.save = 'Revisa el código OACI'
    else if (Object.keys(sigErrors).length) found.save = 'Revisa los cargos que firman'
    else if (found.name || found.nit) found.save = 'Nombre y NIT son obligatorios'
    setErrors(found)
    if (found.save) return
    if (canEditStatus && org.active !== false && !form.active && confirmed !== true) { setConfirmOff(true); return }
    setSaving(true)
    try {
      const fixed = { stationLeader: titleName(form.stationLeader), ...(locked ? {} : { name: properName(form.name), nit: toNit(form.nit) }) }
      const data = {
        city: form.city.trim(), ...fixed,
        ...(linked ? {} : headerData(form)),
        ...(canEditStatus ? { sector: form.sector, active: form.active, templateId: form.templateId, icaoCode: form.icaoCode } : {}),
        updatedAt: serverTimestamp(),
      }
      const before = org.templateId || ''
      if (canEditStatus && form.templateId !== before) {
        const batch = writeBatch(db)
        batch.update(orgDoc(org.id), data)
        trackTemplateUse(batch, org.id, before, form.templateId)
        await batch.commit()
      } else await updateDoc(orgDoc(org.id), data)
      setForm(p => ({ ...p, ...fixed }))
      onSaved?.({ ...org, ...data, logoUrl })
      toast('Organización actualizada')
    } catch (err) { vibrate(ERROR_PULSE); setErrors({ save: 'Error al guardar: ' + errorText(err) }) } finally { setSaving(false) }
  }

  const handleLogo = (file) => {
    const problem = logoError(file)
    setErrors({ logo: problem })
    if (problem) return
    if (logoUrl) setNewLogo(file)   // cambia el encabezado de los informes nuevos: se confirma
    else uploadLogo(file)
  }

  const uploadLogo = async (file) => {
    setUploading(true)
    try {
      const r = brandingLogoRef(org.id, `logo-${Date.now()}.${logoExt(file)}`)
      await uploadBytes(r, file, { contentType: file.type })
      const url = await getDownloadURL(r)
      await updateDoc(orgDoc(org.id), { logoUrl: url, updatedAt: serverTimestamp() })
      setLogoUrl(url)
      onSaved?.({ ...org, ...form, logoUrl: url })
    } catch (err) { setErrors({ logo: 'Error al subir el logo: ' + errorText(err) }) } finally { setUploading(false) }
  }

  return (
    <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:[&>:is(h3,p,button,[role=alert])]:col-span-2">
      <div className={locked ? 'grid grid-cols-1 min-[420px]:grid-cols-[1fr_8rem] gap-3.5' : 'lg:contents'}>
        <Field label="Nombre *" error={errors.name}><input {...typed.text} value={form.name} onChange={e=>set('name',e.target.value)} readOnly={locked} className={`${inputCls} ${lockCls}`}/></Field>
        {locked && <Field label="Código OACI"><input value={form.icaoCode || '—'} readOnly className={`${inputCls} ${lockCls}`}/></Field>}
      </div>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5 lg:contents">
        <Field label="NIT *" error={errors.nit}><input {...typed.code} value={form.nit} onChange={e=>set('nit',e.target.value)} readOnly={locked} className={`${inputCls} num ${lockCls}`}/></Field>
        <Field label="Ciudad"><input value={form.city} onChange={e=>set('city',e.target.value)} className={inputCls}/></Field>
      </div>
      {canEditStatus && (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5 lg:contents">
          <Field label="Sector">
            <select value={form.sector} onChange={e=>set('sector',e.target.value)} className={inputCls}>
              {SECTORS.map(s=><option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Estado">
            <select value={form.active ? '1' : '0'} onChange={e=>set('active',e.target.value==='1')} className={inputCls}>
              <option value="1">Activa</option><option value="0">Inactiva</option>
            </select>
          </Field>
        </div>
      )}

      <Field label="Líder de Estación">
        <input {...typed.person} value={form.stationLeader} onChange={e=>set('stationLeader',e.target.value)} maxLength={80} className={inputCls}/>
        <p className="text-[14px] text-ink-2 mt-1">Sale en la línea de firma de los informes. Vacío, queda en blanco.</p>
      </Field>
      {canEditStatus && (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5 lg:contents">
          <Field label="Plantilla oficial">
            <select value={form.templateId} onChange={e=>set('templateId',e.target.value)} className={inputCls}>
              <option value="">Sin plantilla (encabezado propio)</option>
              {templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Código OACI" error={errors.icaoCode}>
            <input {...typed.code} value={form.icaoCode} onChange={e=>set('icaoCode',e.target.value.toUpperCase().replace(/[^A-Z]/g,''))} maxLength={4} placeholder="SKYP" className={inputCls}/>
          </Field>
        </div>
      )}

      {!linked ? (
        <HeaderFields title="Encabezado del informe PDF (opcional)" form={form} set={set} setForm={setForm}
          logoUrl={logoUrl} uploading={uploading} onLogo={handleLogo} error={errors.logo}/>
      ) : (
        <>
          <p className="text-[14px] font-medium">Formato oficial administrado por REVIX{canEditStatus ? '. Se edita en Plantillas oficiales.' : ''}</p>
          {template
            ? <HeaderFields title="Encabezado del informe PDF" form={headerForm(template)} logoUrl={template.logoUrl} readOnly/>
            : <ErrorNote>{errors.logo}</ErrorNote>}
        </>
      )}

      <ErrorNote>{errors.save}</ErrorNote>
      <ActionButton variant="primary" size="lg" onClick={handleSave} disabled={saving}>
        {saving ? 'Guardando...' : 'Guardar organización'}
      </ActionButton>

      {confirmOff && (
        <ConfirmSheet title={`¿Desactivar ${org.name}?`} confirmLabel="Desactivar"
          onConfirm={()=>{ setConfirmOff(false); handleSave(true) }} onCancel={()=>setConfirmOff(false)}>
          <p>Sus usuarios no podrán guardar nada hasta que la actives de nuevo. Los datos se conservan.</p>
        </ConfirmSheet>
      )}
      {newLogo && (
        <ConfirmSheet title={`¿Reemplazar el logo de ${org.name}?`} confirmLabel="Reemplazar"
          onConfirm={()=>{ setNewLogo(null); uploadLogo(newLogo) }} onCancel={()=>setNewLogo(null)}>
          <p>Los informes nuevos usarán {newLogo.name}. Los ya emitidos conservan el anterior.</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
