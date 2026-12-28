import { useState } from 'react'
import { updateDoc, serverTimestamp } from 'firebase/firestore'
import { uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import { orgDoc, brandingLogoRef } from '../lib/paths'
import { toast } from '../lib/toast'
import { DEFAULT_SIGNATURE_LABELS, SIGNATURE_LIMITS, validateSignatureLabels } from '../utils/signatureLabels'
import { ActionButton, ConfirmSheet, ErrorNote, Field, inputCls } from './ui'
import { errorText } from '../lib/errorText'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']
const MAX_LOGO_BYTES = 1024 * 1024
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg' }

const SIG_FIELDS = [
  { key: 'inspector', formKey: 'sigInspector', label: 'Inspector (firma 1)', options: ['Bombero Inspector', 'Brigadista', 'Inspector SST', 'Técnico HSE', 'Coordinador de brigada'] },
  { key: 'responsable', formKey: 'sigResponsable', label: 'Responsable (firma 2)', options: ['Oficial de Servicio', 'Coordinador SST', 'Jefe de mantenimiento', 'Responsable de la sede'] },
  { key: 'supervisor', formKey: 'sigSupervisor', label: 'Supervisor (firma 3)', options: ['Líder de Estación', 'Jefe de brigada', 'Supervisor HSE', 'Gerente de la sede'] },
  { key: 'column', formKey: 'sigColumn', label: 'Encabezado de la columna de firma', options: ['FIRMA BOMBERO QUE EFECTUÓ LA REVISIÓN', 'FIRMA BRIGADISTA QUE EFECTUÓ LA REVISIÓN', 'FIRMA DE QUIEN EFECTUÓ LA REVISIÓN'] },
]

const Sub = ({ children }) => <h3 className="font-title text-[16px] leading-tight pt-2">{children}</h3>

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
  const [errors, setErrors] = useState({})
  const [confirmOff, setConfirmOff] = useState(false)
  const [newLogo, setNewLogo] = useState(null) // archivo pendiente de confirmar
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors({}) }
  const sigErrors = validateSignatureLabels({
    inspector: form.sigInspector, responsable: form.sigResponsable, supervisor: form.sigSupervisor, column: form.sigColumn,
  })
  const resetSignatures = () => setForm(p => ({ ...p, sigInspector: '', sigResponsable: '', sigSupervisor: '', sigColumn: '' }))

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
      toast('Organización actualizada')
    } catch (err) { setErrors({ save: 'Error al guardar: ' + errorText(err) }) } finally { setSaving(false) }
  }

  const handleLogo = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const ext = LOGO_TYPES[file.type]
    setErrors({})
    if (!ext) { setErrors({ logo: 'El logo debe ser PNG o JPG' }); return }
    if (file.size > MAX_LOGO_BYTES) { setErrors({ logo: 'El logo no puede pesar más de 1 MB' }); return }
    if (logoUrl) setNewLogo(file)   // reemplazar borra el anterior: se confirma
    else uploadLogo(file)
  }

  const uploadLogo = async (file) => {
    const ext = LOGO_TYPES[file.type]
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

      <Sub>Encabezado del informe PDF (opcional)</Sub>
      <div className="flex items-center gap-3.5">
        <div className="size-16 shrink-0 bg-white border border-border rounded-md flex items-center justify-center overflow-hidden">
          {logoUrl ? <img src={logoUrl} alt="logo" className="max-w-full max-h-full"/>
                   : <span className="font-title text-[14px]">REVIX</span>}
        </div>
        <label className={`inline-flex items-center justify-center min-h-12 px-4 rounded-md bg-surface border border-border font-medium text-[15px] cursor-pointer ${uploading ? 'text-ink-2' : ''}`}>
          {uploading ? 'Subiendo...' : (logoUrl ? 'Cambiar logo' : 'Subir logo')}
          <input type="file" accept="image/png,image/jpeg" onChange={handleLogo} disabled={uploading} className="hidden"/>
        </label>
      </div>
      <p className="text-[14px] text-ink-2">PNG o JPG, máximo 1 MB. Sin logo se usa el de REVIX.</p>
      <ErrorNote>{errors.logo}</ErrorNote>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
        <Field label="Código"><input value={form.formCode} onChange={e=>set('formCode',e.target.value)} placeholder="MSER 5.0-12-006" className={`${inputCls} num`}/></Field>
        <Field label="Versión"><input value={form.formVersion} onChange={e=>set('formVersion',e.target.value)} placeholder="04" className={`${inputCls} num`}/></Field>
        <Field label="Aprobación"><input value={form.formApprovalDate} onChange={e=>set('formApprovalDate',e.target.value)} placeholder="29/11/2022" className={`${inputCls} num`}/></Field>
      </div>
      <p className="text-[14px] text-ink-2">La fila de control documental aparece siempre en el PDF. Si dejas un campo vacío, sale en blanco para llenarlo a mano.</p>

      <Sub>Cargos que firman el formato</Sub>
      <p className="text-[14px] text-ink-2">Elige una sugerencia o escribe el cargo. Vacío usa el texto del formato.</p>
      {SIG_FIELDS.map(f => (
        <Field key={f.key} label={f.label}>
          <input list={`sig-${f.key}`} value={form[f.formKey]} onChange={e=>set(f.formKey,e.target.value)}
            placeholder={DEFAULT_SIGNATURE_LABELS[f.key]} maxLength={SIGNATURE_LIMITS[f.key] + 20}
            aria-invalid={!!sigErrors[f.key]} className={inputCls}/>
          <datalist id={`sig-${f.key}`}>{f.options.map(o => <option key={o} value={o}/>)}</datalist>
          {sigErrors[f.key] && <p role="alert" className="text-[14px] text-red mt-1">{sigErrors[f.key]}</p>}
        </Field>
      ))}
      <ActionButton variant="secondary" size="md" onClick={resetSignatures}>Restablecer textos del formato</ActionButton>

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
          <p>El logo actual se borra y los informes usarán {newLogo.name}.</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
