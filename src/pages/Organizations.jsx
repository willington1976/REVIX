import { useState, useEffect } from 'react'
import LoadingNote from '../components/LoadingNote'
import { getDocs, writeBatch, query, orderBy, serverTimestamp, doc } from 'firebase/firestore'
import { db } from '../firebase'
import { orgsCol, siteDoc } from '../lib/paths'
import { TopBar, AppFooter } from '../components/AppShell'
import NewUserForm from '../components/NewUserForm'
import OrgEditor from '../components/OrgEditor'
import SitesManager from '../components/SitesManager'
import FormatTemplates from './FormatTemplates'
import NormalizeData from '../components/NormalizeData'
import UpdateCatalog from '../components/UpdateCatalog'
import { OrgActiveSheet, DeleteOrgSheet } from '../components/OrgActions'
import { useAuth } from '../contexts/AuthContext'
import { listTemplates, templateFromOrg, trackTemplateUse } from '../lib/templates'
import { ActionButton, EmptyState, ErrorNote, Field, Icon, Num, PlatePicture, inputCls, typed } from '../components/ui'
import { errorText } from '../lib/errorText'
import { freeText, nit, properName } from '../utils/normalize'

const SECTORS = ['Empresa','Aeropuerto','Colegio','Hospital','Conjunto residencial','Otro']

const EMPTY = { name:'', nit:'', sector:'Empresa', city:'', siteName:'', siteAddress:'', templateId:'', icaoCode:'' }

export default function Organizations() {
  // Llegar a la lista sale del modo soporte. Aquí y no en el enlace: limpiar el modo antes de
  // navegar haría que la ruta de origen (needsOrg) redirigiera a Hoy.
  const { supportOrgId, setSupportOrgId } = useAuth()
  useEffect(() => { if (supportOrgId) setSupportOrgId(null) }, [supportOrgId, setSupportOrgId])
  const [orgs, setOrgs] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [adminFor, setAdminFor] = useState(null) // organización a la que se crea el administrador
  const [justCreated, setJustCreated] = useState(null) // organización recién creada
  const [errors, setErrors] = useState({})
  const [templatesView, setTemplatesView] = useState(null) // null = lista de organizaciones · { openId }
  const [normalizing, setNormalizing] = useState(false)
  const [updatingCatalog, setUpdatingCatalog] = useState(false)
  const [copying, setCopying] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [templates, setTemplates] = useState([])
  const [toggling, setToggling] = useState(null) // organización a desactivar o reactivar
  const [deleting, setDeleting] = useState(null) // organización a eliminar
  const loadTemplates = () => listTemplates().then(setTemplates).catch(console.error)
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); setErrors({}) }

  const load = async () => {
    try {
      const snap = await getDocs(query(orgsCol(), orderBy('createdAt', 'desc')))
      setOrgs(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    } catch (err) { console.error(err) } finally { setLoading(false) }
  }
  useEffect(() => { load(); loadTemplates() }, [])

  const toggleOrg = (orgId) => { setOpenId(openId === orgId ? null : orgId); setCopyError('') }

  const copyToTemplate = async (org) => {
    setCopying(true); setCopyError('')
    try {
      const openId = await templateFromOrg(org)
      await loadTemplates()
      setTemplatesView({ openId })
    }
    catch (err) { setCopyError('Error al crear la plantilla: ' + errorText(err)) }
    finally { setCopying(false) }
  }

  const handleCreate = async () => {
    const found = {}
    for (const k of ['name', 'nit', 'siteName']) if (!form[k].trim()) found[k] = 'Campo obligatorio'
    if (form.icaoCode && form.icaoCode.length !== 4) found.icaoCode = 'Son 4 letras, por ejemplo SKYP'
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    try {
      const ref = doc(orgsCol())              // id automático
      const batch = writeBatch(db)
      batch.set(ref, {
        name: properName(form.name), nit: nit(form.nit), sector: form.sector,
        city: form.city.trim(), active: true, createdAt: serverTimestamp(),
        templateId: form.templateId, icaoCode: form.icaoCode,
      })
      trackTemplateUse(batch, ref.id, '', form.templateId)
      batch.set(siteDoc(ref.id, 'principal'), {
        name: properName(form.siteName), address: freeText(form.siteAddress), active: true, zones: [],
      })
      await batch.commit()
      setJustCreated({ id: ref.id, name: properName(form.name) })
      setForm(EMPTY); setShowForm(false)
      await load()
    } catch (err) { setErrors({ action: 'Error al crear la organización: ' + errorText(err) }) } finally { setSaving(false) }
  }

  if (adminFor) return (
    <NewUserForm title="Nuevo administrador" isSuperAdmin orgs={orgs} lockedRole="admin" lockedOrgId={adminFor.id}
      onCancel={()=>setAdminFor(null)} onCreated={()=>setAdminFor(null)}/>
  )

  const h2 = 'font-title text-[18px] leading-tight pb-2 mb-3.5 border-b border-border'

  if (templatesView) return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Plantillas oficiales"/>
      <div className="p-4 flex flex-col gap-4">
        <ActionButton variant="text" icon="left" onClick={()=>setTemplatesView(null)}>Volver a organizaciones</ActionButton>
        <FormatTemplates openId={templatesView.openId} onChanged={loadTemplates}/>
      </div>
      <AppFooter/>
    </div>
  )

  if (normalizing) return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Normalizar datos"/>
      <div className="p-4 flex flex-col gap-4">
        <ActionButton variant="text" icon="left" onClick={()=>setNormalizing(false)}>Volver a organizaciones</ActionButton>
        <NormalizeData onApplied={load}/>
      </div>
      <AppFooter/>
    </div>
  )

  if (updatingCatalog) return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Actualizar catálogo"/>
      <div className="p-4 flex flex-col gap-4">
        <ActionButton variant="text" icon="left" onClick={()=>setUpdatingCatalog(false)}>Volver a organizaciones</ActionButton>
        <UpdateCatalog/>
      </div>
      <AppFooter/>
    </div>
  )

  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Organizaciones" back
        right={
          <button onClick={()=>setShowForm(s=>!s)} aria-label={showForm ? 'Cerrar formulario' : 'Nueva organización'}
            className="size-12 shrink-0 flex items-center justify-center btn-primary pressable rounded-md">
            <Icon name={showForm ? 'x' : 'plus'} size={24} />
          </button>
        }/>

      <div className="p-4 flex flex-col gap-4">
        <div className="contents lg:grid lg:grid-cols-3 lg:gap-4">
          <ActionButton variant="secondary" icon="file" onClick={()=>setTemplatesView({})}>Plantillas oficiales</ActionButton>
          <ActionButton variant="secondary" icon="pen" onClick={()=>setNormalizing(true)}>Normalizar datos</ActionButton>
          <ActionButton variant="secondary" icon="refresh" onClick={()=>setUpdatingCatalog(true)}>Actualizar catálogo</ActionButton>
        </div>
        {showForm && (
          <section className="card p-4 flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:[&>:is(h3,p,button,[role=alert])]:col-span-2">
            <h2 className={`${h2} lg:col-span-2`}>Nueva organización</h2>
            <Field label="Nombre *" error={errors.name}><input {...typed.text} value={form.name} onChange={e=>set('name',e.target.value)} className={inputCls}/></Field>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3.5 lg:contents">
              <Field label="NIT *" error={errors.nit}><input {...typed.code} value={form.nit} onChange={e=>set('nit',e.target.value)} placeholder="900.123.456-7" className={`${inputCls} num`}/></Field>
              <Field label="Ciudad"><input value={form.city} onChange={e=>set('city',e.target.value)} className={inputCls}/></Field>
            </div>
            <Field label="Sector">
              <select value={form.sector} onChange={e=>set('sector',e.target.value)} className={inputCls}>
                {SECTORS.map(s=><option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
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
            <h3 className="font-title text-[16px] leading-tight pt-2">Primera sede</h3>
            <Field label="Nombre de la sede *" error={errors.siteName}><input {...typed.text} value={form.siteName} onChange={e=>set('siteName',e.target.value)} placeholder="Sede principal" className={inputCls}/></Field>
            <Field label="Dirección"><input {...typed.text} value={form.siteAddress} onChange={e=>set('siteAddress',e.target.value)} className={inputCls}/></Field>
            <ErrorNote>{errors.action}</ErrorNote>
            <ActionButton variant="primary" size="lg" onClick={handleCreate} disabled={saving}>
              {saving ? 'Creando...' : 'Crear organización'}
            </ActionButton>
          </section>
        )}

        {justCreated && (
          <section className="card p-4 flex flex-col gap-3" role="status">
            <p>Organización <b>{justCreated.name}</b> creada.</p>
            <ActionButton variant="primary" onClick={()=>setAdminFor(justCreated)}>Crear administrador de esta organización</ActionButton>
            <ActionButton variant="secondary" onClick={()=>setJustCreated(null)}>Ahora no</ActionButton>
          </section>
        )}

        {loading ? (
          <LoadingNote className="text-[16px] text-ink-2" label="Cargando organizaciones..." />
        ) : orgs.length === 0 ? (
          <EmptyState title="Aún no hay organizaciones" />
        ) : orgs.map(o => (
          <div key={o.id} className={`card ${o.active===false ? 'bg-page' : ''}`}>
            <button onClick={()=>toggleOrg(o.id)} aria-expanded={openId === o.id}
              className="w-full min-h-16 px-4 py-3 flex items-center gap-3 text-left">
              <span className="flex-1 min-w-0">
                <span className="block font-title text-[17px] leading-tight">{o.name}</span>
                <span className="block text-[15px] text-ink-2">
                  {o.nit && <><Num>{`NIT ${o.nit}`}</Num> · </>}{o.sector}{o.city ? ` · ${o.city}` : ''}
                </span>
              </span>
              {o.active===false && <span className="inline-flex items-center gap-1 text-[14px] font-medium text-red"><PlatePicture status="exp" className="size-4" />{o.status === 'deleting' ? 'Eliminación pendiente' : 'Desactivada'}</span>}
              <Icon name="down" size={20} className={`transition-transform ${openId === o.id ? '' : '-rotate-90'}`} />
            </button>

            {openId === o.id && o.status === 'deleting' && (
              <div className="px-4 pb-4 pt-3 border-t border-line flex flex-col gap-4">
                <p>La eliminación no terminó. Vuelve a ejecutarla para borrar lo que falta.</p>
                <ActionButton variant="secondary" icon="trash" className="!text-red" onClick={()=>setDeleting(o)}>Eliminar organización</ActionButton>
              </div>
            )}
            {openId === o.id && o.status !== 'deleting' && (
              <div className="px-4 pb-4 pt-3 border-t border-line flex flex-col gap-4">
                {o.active !== false && <ActionButton variant="secondary" onClick={()=>setAdminFor(o)}>Crear administrador</ActionButton>}
                <SitesManager orgId={o.id}/>
                <h3 className={h2}>Datos de la organización</h3>
                <OrgEditor key={o.id} org={o} canEditStatus templates={templates} onSaved={load}/>
                {!o.templateId && (
                  <>
                    <ErrorNote>{copyError}</ErrorNote>
                    <ActionButton variant="secondary" icon="file" onClick={()=>copyToTemplate(o)} disabled={copying}>
                      {copying ? 'Creando...' : 'Crear plantilla a partir de esta organización'}
                    </ActionButton>
                  </>
                )}
                <h3 className={h2}>Estado de la organización</h3>
                <ActionButton variant="secondary" onClick={()=>setToggling(o)}>{o.active === false ? 'Reactivar' : 'Desactivar'}</ActionButton>
                <ActionButton variant="secondary" icon="trash" className="!text-red" onClick={()=>setDeleting(o)}>Eliminar organización</ActionButton>
              </div>
            )}
          </div>
        ))}
      </div>
      {toggling && <OrgActiveSheet org={toggling} onClose={()=>setToggling(null)} onDone={load}/>}
      {deleting && <DeleteOrgSheet org={deleting} onClose={()=>setDeleting(null)} onDone={load}
        onDeactivate={()=>{ setDeleting(null); setToggling(deleting) }}/>}
      <AppFooter/>
    </div>
  )
}
