import { useState } from 'react'
import { updateDoc, serverTimestamp } from 'firebase/firestore'
import { uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import { orgDoc, brandingLogoRef } from '../lib/paths'
import { DEFAULT_SIGNATURE_LABELS } from '../utils/signatureLabels'
import { ActionButton, Field, inputCls, textareaCls } from './ui'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']
const MAX_LOGO_BYTES = 1024 * 1024
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg' }

const Sub = ({ children }) => <h3 className="font-cond font-bold text-[19px] leading-tight pt-2">{children}</h3>

// Datos de la organización y su identidad para el PDF.
// El sector y el estado activo solo los cambia el superadmin (canEditStatus).
export default function OrgEditor({ org, canEditStatus = false, onSaved }) {
  const [form, setForm] = useState({
    name: org.name || '', nit: org.nit || '', city: org.city || '',
    sector: org.sector || 'Empresa', active: org.active !== false,
    formCode: org.formCode || '', formVersion: org.formVersion || '', formApprovalDate: org.formApprovalDate || '',
    sigInspector: org.signatureLabels?.inspector || '', sigResponsable: org.signatureLabels?.responsable || '',
    sigSupervisor: org.signatureLabels?.supervisor || '', sigColumn: org.signatureLabels?.column || '',
  })
  const [logoUrl, setLogoUrl] = useState(org.logoUrl || '')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleSave = async () => {
    if (!form.name.trim() || !form.nit.trim()) { alert('Nombre y NIT son obligatorios'); return }
    setSaving(true)
    try {
      const data = {
        name: form.name.trim(), nit: form.nit.trim(), city: form.city.trim(),
        formCode: form.formCode.trim(), formVersion: form.formVersion.trim(),
        formApprovalDate: form.formApprovalDate.trim(),
        signatureLabels: {
          inspector: form.sigInspector.trim(), responsable: form.sigResponsable.trim(),
          supervisor: form.sigSupervisor.trim(), column: form.sigColumn.trim(),
        },
        updatedAt: serverTimestamp(),
        ...(canEditStatus ? { sector: form.sector, active: form.active } : {}),
      }
      await updateDoc(orgDoc(org.id), data)
      onSaved?.({ ...org, ...data, logoUrl })
      alert('Organización actualizada')
    } catch (err) { alert('Error al guardar: ' + err.message) } finally { setSaving(false) }
  }

  const handleLogo = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const ext = LOGO_TYPES[file.type]
    if (!ext) { alert('El logo debe ser PNG o JPG'); return }
    if (file.size > MAX_LOGO_BYTES) { alert('El logo no puede pesar más de 1 MB'); return }
    setUploading(true)
    try {
      const r = brandingLogoRef(org.id, ext)
      await uploadBytes(r, file, { contentType: file.type })
      const url = await getDownloadURL(r)
      await updateDoc(orgDoc(org.id), { logoUrl: url, updatedAt: serverTimestamp() })
      // Si antes había un logo con otra extensión, se borra para no dejar huérfanos
      const other = ext === 'png' ? 'jpg' : 'png'
      try { await deleteObject(brandingLogoRef(org.id, other)) } catch { /* no existía */ }
      setLogoUrl(url)
      onSaved?.({ ...org, ...form, logoUrl: url })
    } catch (err) { alert('Error al subir el logo: ' + err.message) } finally { setUploading(false) }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <Field label="Nombre *"><input value={form.name} onChange={e=>set('name',e.target.value)} className={inputCls}/></Field>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5">
        <Field label="NIT *"><input value={form.nit} onChange={e=>set('nit',e.target.value)} className={`${inputCls} num`}/></Field>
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

      <Sub>Encabezado del informe PDF (opcional)</Sub>
      <div className="flex items-center gap-3.5">
        <div className="size-16 shrink-0 bg-white border-2 border-ink flex items-center justify-center overflow-hidden">
          {logoUrl ? <img src={logoUrl} alt="logo" className="max-w-full max-h-full"/>
                   : <span className="font-cond-x font-black text-[18px]">REVIX</span>}
        </div>
        <label className={`inline-flex items-center justify-center min-h-14 px-5 rounded-md bg-red text-white font-cond font-bold uppercase tracking-[.03em] text-[18px] cursor-pointer ${uploading ? 'opacity-60' : ''}`}>
          {uploading ? 'Subiendo...' : (logoUrl ? 'Cambiar logo' : 'Subir logo')}
          <input type="file" accept="image/png,image/jpeg" onChange={handleLogo} disabled={uploading} className="hidden"/>
        </label>
      </div>
      <p className="text-[14px] text-ink-2">PNG o JPG, máximo 1 MB. Sin logo se usa el de REVIX.</p>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
        <Field label="Código"><input value={form.formCode} onChange={e=>set('formCode',e.target.value)} placeholder="MSER 5.0-12-006" className={`${inputCls} num`}/></Field>
        <Field label="Versión"><input value={form.formVersion} onChange={e=>set('formVersion',e.target.value)} placeholder="04" className={`${inputCls} num`}/></Field>
        <Field label="Aprobación"><input value={form.formApprovalDate} onChange={e=>set('formApprovalDate',e.target.value)} placeholder="29/11/2022" className={`${inputCls} num`}/></Field>
      </div>
      <p className="text-[14px] text-ink-2">Si completas alguno de estos tres campos, el PDF muestra la franja institucional.</p>

      <Sub>Etiquetas de firma del PDF (opcional)</Sub>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
        <Field label="Firma 1"><input value={form.sigInspector} onChange={e=>set('sigInspector',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.inspector} className={inputCls}/></Field>
        <Field label="Firma 2"><input value={form.sigResponsable} onChange={e=>set('sigResponsable',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.responsable} className={inputCls}/></Field>
        <Field label="Firma 3"><input value={form.sigSupervisor} onChange={e=>set('sigSupervisor',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.supervisor} className={inputCls}/></Field>
      </div>
      <Field label="Título de la columna de firma (una línea por renglón)">
        <textarea rows={3} value={form.sigColumn} onChange={e=>set('sigColumn',e.target.value)}
          placeholder={DEFAULT_SIGNATURE_LABELS.column} className={textareaCls}/>
      </Field>

      <ActionButton variant="primary" size="lg" onClick={handleSave} disabled={saving}>
        {saving ? 'Guardando...' : 'Guardar organización'}
      </ActionButton>
    </div>
  )
}
