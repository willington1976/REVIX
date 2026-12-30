import { vibrate, ERROR_PULSE } from '../lib/motion'
import { useEffect, useState } from 'react'
import { setDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import LoadingNote from '../components/LoadingNote'
import HeaderFields from '../components/HeaderFields'
import { headerData, headerErrors, headerForm, logoError } from '../utils/headerForm'
import { ActionButton, EmptyState, ErrorNote, Field, Icon, inputCls } from '../components/ui'
import { listTemplates, uploadTemplateLogo } from '../lib/templates'
import { templateDoc } from '../lib/paths'
import { errorText } from '../lib/errorText'
import { toast } from '../lib/toast'

function TemplateEditor({ template, onSaved }) {
  const [ref] = useState(() => templateDoc(template.id))   // sin id: documento nuevo
  const [form, setForm] = useState({ name: template.name || '', ...headerForm(template) })
  const [logoUrl, setLogoUrl] = useState(template.logoUrl || '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors({}) }

  // El logo solo queda en la plantilla al guardar.
  const pickLogo = async (file) => {
    const problem = logoError(file)
    setErrors({ logo: problem })
    if (problem) return
    setUploading(true)
    try { setLogoUrl(await uploadTemplateLogo(ref.id, file)) }
    catch (err) { setErrors({ logo: 'Error al subir el logo: ' + errorText(err) }) }
    finally { setUploading(false) }
  }

  const save = async () => {
    if (!form.name.trim()) { setErrors({ name: 'El nombre es obligatorio' }); return }
    if (Object.keys(headerErrors(form)).length) { setErrors({ save: 'Revisa los cargos que firman' }); return }
    setSaving(true)
    try {
      const data = { name: form.name.trim(), logoUrl, ...headerData(form), updatedAt: serverTimestamp() }
      if (template.id) await updateDoc(ref, data)
      else await setDoc(ref, { ...data, createdAt: serverTimestamp() })
      toast('Plantilla guardada')
      await onSaved()
    } catch (err) { vibrate(ERROR_PULSE); setErrors({ save: 'Error al guardar: ' + errorText(err) }) } finally { setSaving(false) }
  }

  return (
    <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:[&>:is(h3,p,button,[role=alert])]:col-span-2">
      <Field label="Nombre de la plantilla *" error={errors.name} className="lg:col-span-2">
        <input value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Aerocivil, MSER 5.0-12-006 v04" className={inputCls}/>
      </Field>
      <HeaderFields title="Encabezado del informe PDF" form={form} set={set} setForm={setForm}
        logoUrl={logoUrl} uploading={uploading} onLogo={pickLogo} error={errors.logo}/>
      <ErrorNote>{errors.save}</ErrorNote>
      <ActionButton variant="primary" size="lg" onClick={save} disabled={saving || uploading}>
        {saving ? 'Guardando...' : 'Guardar plantilla'}
      </ActionButton>
    </div>
  )
}

// Solo superadmin: se muestra dentro de Organizaciones.
export default function FormatTemplates({ openId: initial, onChanged }) {
  const [templates, setTemplates] = useState(null)
  const [openId, setOpenId] = useState(initial || null)   // 'new' = plantilla nueva
  const [error, setError] = useState('')

  const load = () => listTemplates().then(setTemplates).catch(err => setError('No se pudieron cargar las plantillas: ' + errorText(err)))
  useEffect(() => { load() }, [])
  const saved = async () => { setOpenId(null); await load(); onChanged?.() }

  if (!templates) return error ? <ErrorNote>{error}</ErrorNote> : <LoadingNote className="text-ink-2" label="Cargando plantillas..." />
  return (
    <>
      <ActionButton variant="secondary" icon={openId === 'new' ? 'x' : 'plus'} onClick={()=>setOpenId(openId === 'new' ? null : 'new')}>
        {openId === 'new' ? 'Cancelar' : 'Nueva plantilla'}
      </ActionButton>
      {openId === 'new' && (
        <section className="card p-4"><TemplateEditor template={{}} onSaved={saved}/></section>
      )}
      {templates.length === 0 && openId !== 'new' && <EmptyState title="Aún no hay plantillas" />}
      {templates.map(t => (
        <div key={t.id} className="card">
          <button onClick={()=>setOpenId(openId === t.id ? null : t.id)} aria-expanded={openId === t.id}
            className="w-full min-h-16 px-4 py-3 flex items-center gap-3 text-left">
            <span className="flex-1 min-w-0 font-title text-[17px] leading-tight">{t.name}</span>
            <Icon name="down" size={20} className={`transition-transform ${openId === t.id ? '' : '-rotate-90'}`} />
          </button>
          {openId === t.id && <div className="px-4 pb-4 pt-3 border-t border-line"><TemplateEditor template={t} onSaved={saved}/></div>}
        </div>
      ))}
    </>
  )
}
