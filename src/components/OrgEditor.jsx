import { useState } from 'react'
import { updateDoc, serverTimestamp } from 'firebase/firestore'
import { uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import { orgDoc, brandingLogoRef } from '../lib/paths'
import { inp, lbl, btnPrimary } from '../lib/formStyles'
import { DEFAULT_SIGNATURE_LABELS } from '../utils/signatureLabels'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']
const MAX_LOGO_BYTES = 1024 * 1024
const LOGO_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg' }

const Field = ({ label, children }) => <div><label style={lbl}>{label}</label>{children}</div>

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
    <div style={{display:'flex',flexDirection:'column',gap:14}}>
      <Field label="Nombre *"><input value={form.name} onChange={e=>set('name',e.target.value)} style={inp}/></Field>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
        <Field label="NIT *"><input value={form.nit} onChange={e=>set('nit',e.target.value)} style={inp}/></Field>
        <Field label="Ciudad"><input value={form.city} onChange={e=>set('city',e.target.value)} style={inp}/></Field>
      </div>
      {canEditStatus && (
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
          <Field label="Sector">
            <select value={form.sector} onChange={e=>set('sector',e.target.value)} style={{...inp,cursor:'pointer'}}>
              {SECTORS.map(s=><option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Estado">
            <select value={form.active ? '1' : '0'} onChange={e=>set('active',e.target.value==='1')} style={{...inp,cursor:'pointer'}}>
              <option value="1">Activa</option><option value="0">Inactiva</option>
            </select>
          </Field>
        </div>
      )}

      <p style={{...lbl,margin:'6px 0 0',color:'#94A3B8'}}>Encabezado del informe PDF (opcional)</p>
      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <div style={{width:64,height:64,borderRadius:10,background:'#fff',display:'flex',alignItems:'center',
                     justifyContent:'center',overflow:'hidden',flexShrink:0}}>
          {logoUrl ? <img src={logoUrl} alt="logo" style={{maxWidth:'100%',maxHeight:'100%'}}/>
                   : <span style={{fontSize:10,color:'#64748B'}}>REVIX</span>}
        </div>
        <label style={{...btnPrimary,display:'inline-flex',alignItems:'center',padding:'0 16px',opacity:uploading?0.6:1}}>
          {uploading ? 'Subiendo...' : (logoUrl ? 'Cambiar logo' : 'Subir logo')}
          <input type="file" accept="image/png,image/jpeg" onChange={handleLogo} disabled={uploading} style={{display:'none'}}/>
        </label>
      </div>
      <p style={{fontSize:11,color:'#475569',margin:0}}>PNG o JPG, máximo 1 MB. Sin logo se usa el de REVIX.</p>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8}}>
        <Field label="Código"><input value={form.formCode} onChange={e=>set('formCode',e.target.value)} placeholder="MSER 5.0-12-006" style={inp}/></Field>
        <Field label="Versión"><input value={form.formVersion} onChange={e=>set('formVersion',e.target.value)} placeholder="04" style={inp}/></Field>
        <Field label="Aprobación"><input value={form.formApprovalDate} onChange={e=>set('formApprovalDate',e.target.value)} placeholder="29/11/2022" style={inp}/></Field>
      </div>
      <p style={{fontSize:11,color:'#475569',margin:0}}>Si completas alguno de estos tres campos, el PDF muestra la franja institucional.</p>

      <p style={{...lbl,margin:'6px 0 0',color:'#94A3B8'}}>Etiquetas de firma del PDF (opcional)</p>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8}}>
        <Field label="Firma 1"><input value={form.sigInspector} onChange={e=>set('sigInspector',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.inspector} style={inp}/></Field>
        <Field label="Firma 2"><input value={form.sigResponsable} onChange={e=>set('sigResponsable',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.responsable} style={inp}/></Field>
        <Field label="Firma 3"><input value={form.sigSupervisor} onChange={e=>set('sigSupervisor',e.target.value)} placeholder={DEFAULT_SIGNATURE_LABELS.supervisor} style={inp}/></Field>
      </div>
      <Field label="Título de la columna de firma (una línea por renglón)">
        <textarea rows={3} value={form.sigColumn} onChange={e=>set('sigColumn',e.target.value)}
          placeholder={DEFAULT_SIGNATURE_LABELS.column} style={{...inp,padding:'10px 16px',resize:'vertical'}}/>
      </Field>

      <button onClick={handleSave} disabled={saving} style={{...btnPrimary,opacity:saving?0.7:1}}>
        {saving ? 'Guardando...' : 'Guardar organización'}
      </button>
    </div>
  )
}
