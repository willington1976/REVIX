import { useState } from 'react'
import { updateDoc, serverTimestamp } from 'firebase/firestore'
import { uploadBytes, getDownloadURL } from 'firebase/storage'
import { orgDoc, brandingLogoRef } from '../lib/paths'
import { toast } from '../lib/toast'
import HeaderFields from './HeaderFields'
import { headerData, headerErrors, headerForm, logoError, logoExt } from '../utils/headerForm'
import { ActionButton, ConfirmSheet, ErrorNote, Field, inputCls } from './ui'
import { errorText } from '../lib/errorText'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']

// Datos de la organización y su identidad para el PDF.
// El sector y el estado activo solo los cambia el superadmin (canEditStatus).
export default function OrgEditor({ org, canEditStatus = false, onSaved }) {
  const [form, setForm] = useState({
    name: org.name || '', nit: org.nit || '', city: org.city || '',
    sector: org.sector || 'Empresa', active: org.active !== false,
    ...headerForm(org),
  })
  const [logoUrl, setLogoUrl] = useState(org.logoUrl || '')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState({})
  const [confirmOff, setConfirmOff] = useState(false)
  const [newLogo, setNewLogo] = useState(null) // archivo pendiente de confirmar
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors({}) }
  const sigErrors = headerErrors(form)

  const handleSave = async (confirmed) => {
    const found = {}
    if (!form.name.trim()) found.name = 'El nombre es obligatorio'
    if (!form.nit.trim()) found.nit = 'El NIT es obligatorio'
    if (Object.keys(sigErrors).length) found.save = 'Revisa los cargos que firman'
    else if (found.name || found.nit) found.save = 'Nombre y NIT son obligatorios'
    setErrors(found)
    if (found.save) return
    if (canEditStatus && org.active !== false && !form.active && confirmed !== true) { setConfirmOff(true); return }
    setSaving(true)
    try {
      const data = {
        name: form.name.trim(), nit: form.nit.trim(), city: form.city.trim(),
        ...headerData(form),
        updatedAt: serverTimestamp(),
        ...(canEditStatus ? { sector: form.sector, active: form.active } : {}),
      }
      await updateDoc(orgDoc(org.id), data)
      onSaved?.({ ...org, ...data, logoUrl })
      toast('Organización actualizada')
    } catch (err) { setErrors({ save: 'Error al guardar: ' + errorText(err) }) } finally { setSaving(false) }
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
    <div className="flex flex-col gap-3.5">
      <Field label="Nombre *" error={errors.name}><input value={form.name} onChange={e=>set('name',e.target.value)} className={inputCls}/></Field>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5">
        <Field label="NIT *" error={errors.nit}><input value={form.nit} onChange={e=>set('nit',e.target.value)} className={`${inputCls} num`}/></Field>
        <Field label="Ciudad"><input value={form.city} onChange={e=>set('city',e.target.value)} className={inputCls}/></Field>
      </div>
      {canEditStatus && (
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5">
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

      <HeaderFields title="Encabezado del informe PDF (opcional)" form={form} set={set} setForm={setForm}
        logoUrl={logoUrl} uploading={uploading} onLogo={handleLogo} error={errors.logo}/>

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
