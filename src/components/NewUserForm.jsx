import { useState } from 'react'
import { createOrgUser } from '../lib/userAdmin'
import { TopBar, AppFooter } from './AppShell'
import { ROLE_CFG } from '../utils/roles'
import { ActionButton, ErrorNote, FieldError, inputCls, labelCls, typed } from './ui'
import { email, titleName } from '../utils/normalize'
import { errorText } from '../lib/errorText'

// Pantalla de creación de usuario, compartida por Gestión de usuarios y Organizaciones.
// lockedRole / lockedOrgId (opcionales) fijan el rol y la organización y los muestran bloqueados.
// isSuperAdmin: el superadmin elige organización (de `orgs`); el admin siempre usa `ownOrgId`.
export default function NewUserForm({ title = 'Nuevo usuario', isSuperAdmin, ownOrgId, orgs = [], lockedRole, lockedOrgId, onCancel, onCreated }) {
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name:'', email:'', password:'', role: lockedRole || 'inspector', orgId: lockedOrgId || '' })
  const [errors, setErrors] = useState({})
  const set = (k,v) => { setForm(p=>({...p,[k]:v})); setErrors(p=>({...p,[k]:'',action:''})) }

  const handleCreate = async () => {
    // El admin siempre crea usuarios en SU organización y nunca superadmin.
    const targetRole = (!isSuperAdmin && form.role==='superadmin') ? 'inspector' : form.role
    const targetOrg = targetRole==='superadmin' ? null : (isSuperAdmin ? form.orgId : ownOrgId)
    const data = { name: titleName(form.name), email: email(form.email), password: form.password }
    const found = {}
    for (const k of ['name','email','password']) if (!data[k]) found[k] = 'Campo obligatorio'
    if (targetRole!=='superadmin' && !targetOrg) found.orgId = 'Selecciona la organización'
    if (form.password && form.password.length < 10) found.password = 'La contraseña debe tener mínimo 10 caracteres'
    setErrors(found)
    if (Object.keys(found).length) return
    setCreating(true)
    try {
      // La cuenta y el perfil se crean en el servidor (Cloud Function createOrgUser)
      await createOrgUser({ ...data, role:targetRole, orgId:targetOrg })
      onCreated?.()
    } catch(err) {
      setErrors(err.code==='functions/already-exists' ? { email: errorText(err) } : { action: 'Error: '+errorText(err) })
    } finally { setCreating(false) }
  }

  return (
  // ── NEW USER FORM ─────────────────────────────────────
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title={title} back/>
      <div className="px-4 py-5 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">

        {/* Selector de rol */}
        <div className="lg:col-span-2">
          <p className={labelCls}>Rol</p>
          <div className={`grid gap-2 ${lockedRole ? 'grid-cols-1' : isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Rol">
            {[
              {v:'inspector',l:'Inspector'},
              {v:'admin',    l:'Admin'},
              ...(isSuperAdmin?[{v:'superadmin',l:'Superadmin'}]:[]),
            ].filter(r => !lockedRole || r.v===lockedRole).map(r => {
              const active = form.role===r.v
              return (
                <button key={r.v} role="radio" aria-checked={active} onClick={()=>set('role',r.v)} disabled={!!lockedRole}
                  className={`min-h-12 px-1 rounded-md border font-medium text-[15px] ${active ? 'bg-ink border-ink text-white' : 'bg-surface border-border text-ink'}`}>
                  {r.l}
                </button>
              )
            })}
          </div>
        </div>

        {[
          {label:'Nombre completo', key:'name', placeholder:'Pedro García', type:'text', hints:typed.person},
          {label:'Correo electrónico', key:'email', placeholder:'inspector@empresa.com', type:'email', hints:{ ...typed.email, autoComplete:'off' }},
          {label:'Contraseña temporal', key:'password', placeholder:'Mínimo 10 caracteres', type:'password'},
        ].map(f => (
          <div key={f.key}>
            <label className={labelCls}>{f.label}</label>
            <input {...f.hints} type={f.type} value={form[f.key]} onChange={e=>set(f.key,e.target.value)}
              placeholder={f.placeholder} aria-invalid={!!errors[f.key]} className={inputCls}/>
            <FieldError>{errors[f.key]}</FieldError>
          </div>
        ))}

        {isSuperAdmin && form.role!=='superadmin' && (
          <div>
            <label className={labelCls}>Organización</label>
            <select value={form.orgId} onChange={e=>set('orgId',e.target.value)} disabled={!!lockedOrgId} className={inputCls}>
              <option value="">Selecciona organización</option>
              {orgs.filter(o=>lockedOrgId ? o.id===lockedOrgId : o.active!==false).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <FieldError>{errors.orgId}</FieldError>
          </div>
        )}

        {/* Vista previa */}
        {form.name && (
          <div className="card p-4 flex items-center gap-3 lg:col-span-2">
            <div className="size-10 shrink-0 bg-page border border-border flex items-center justify-center rounded-md" aria-hidden="true">
              <span className="font-title text-[18px] leading-none">{form.name.charAt(0).toUpperCase()}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-tight break-words">{form.name}</p>
              <p className="text-[14px] text-ink-2 truncate">{form.email||'—'}</p>
            </div>
            <span className="text-[13px] border border-border rounded-md px-1.5 py-0.5">{ROLE_CFG[form.role].label}</span>
          </div>
        )}

        <ErrorNote className="lg:col-span-2">{errors.action}</ErrorNote>

        <div className="grid grid-cols-2 gap-3 mt-1 lg:col-span-2">
          <ActionButton variant="secondary" onClick={onCancel}>Cancelar</ActionButton>
          <ActionButton variant="primary" onClick={handleCreate} disabled={creating}>
            {creating?'Creando...':'Crear usuario'}
          </ActionButton>
        </div>
      </div>
      <AppFooter/>
    </div>
  )
}
