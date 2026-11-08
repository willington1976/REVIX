import { useState } from 'react'
import { setDoc } from 'firebase/firestore'
import { initializeApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, connectAuthEmulator } from 'firebase/auth'
import { userDoc } from '../lib/paths'
import { firebaseConfig, USE_EMULATORS } from '../firebase'
import { TopBar, AppFooter } from './AppShell'
import { ROLE_CFG } from '../utils/roles'
import { ActionButton, inputCls, labelCls } from './ui'

// App secundaria solo para crear cuentas sin cerrar la sesión del admin. Misma configuración que la
// principal; en modo emuladores también apunta al emulador de Auth (nunca a producción).
const secondaryApp = initializeApp(firebaseConfig, 'secondary')
const secondaryAuth = getAuth(secondaryApp)
if (USE_EMULATORS) connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', { disableWarnings: true })

// Pantalla de creación de usuario, compartida por Gestión de usuarios y Organizaciones.
// lockedRole / lockedOrgId (opcionales) fijan el rol y la organización y los muestran bloqueados.
// isSuperAdmin: el superadmin elige organización (de `orgs`); el admin siempre usa `ownOrgId`.
export default function NewUserForm({ title = 'Nuevo usuario', isSuperAdmin, ownOrgId, orgs = [], lockedRole, lockedOrgId, onCancel, onCreated }) {
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ name:'', email:'', password:'', role: lockedRole || 'inspector', orgId: lockedOrgId || '' })
  const set = (k,v) => setForm(p=>({...p,[k]:v}))

  const handleCreate = async () => {
    // El admin siempre crea usuarios en SU organización y nunca superadmin.
    const targetRole = (!isSuperAdmin && form.role==='superadmin') ? 'inspector' : form.role
    const targetOrg = targetRole==='superadmin' ? null : (isSuperAdmin ? form.orgId : ownOrgId)
    if (!form.name||!form.email||!form.password||(targetRole!=='superadmin'&&!targetOrg)) { alert('Completa todos los campos'); return }
    setCreating(true)
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, form.email, form.password)
      await setDoc(userDoc(cred.user.uid), {
        name:form.name, email:form.email, role:targetRole,
        ...(targetOrg ? { orgId:targetOrg } : {}),
        active:true,
        createdAt:new Date().toISOString(),
      })
      await secondaryAuth.signOut()
      onCreated?.()
    } catch(err) {
      alert(err.code==='auth/email-already-in-use' ? 'Correo ya registrado' : 'Error: '+err.message)
    } finally { setCreating(false) }
  }

  return (
  // ── NEW USER FORM ─────────────────────────────────────
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title={title} back/>
      <div className="px-4 py-5 flex flex-col gap-4">

        {/* Selector de rol */}
        <div>
          <p className={labelCls}>Rol</p>
          <div className={`grid gap-2 ${lockedRole ? 'grid-cols-1' : isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Rol">
            {[
              {v:'inspector',l:'Inspector'},
              {v:'admin',    l:'Admin'},
              ...(isSuperAdmin?[{v:'superadmin',l:'Super Admin'}]:[]),
            ].filter(r => !lockedRole || r.v===lockedRole).map(r => {
              const active = form.role===r.v
              return (
                <button key={r.v} role="radio" aria-checked={active} onClick={()=>set('role',r.v)} disabled={!!lockedRole}
                  className={`min-h-14 px-1 rounded-md border-2 border-ink font-cond font-bold uppercase text-[16px] tracking-wide ${active ? 'bg-ink text-paper' : 'bg-card text-ink'}`}>
                  {r.l}
                </button>
              )
            })}
          </div>
        </div>

        {[
          {label:'Nombre completo', key:'name', placeholder:'Pedro García', type:'text'},
          {label:'Correo electrónico', key:'email', placeholder:'inspector@empresa.com', type:'email'},
          {label:'Contraseña temporal', key:'password', placeholder:'Mínimo 6 caracteres', type:'password'},
        ].map(f => (
          <div key={f.key}>
            <label className={labelCls}>{f.label}</label>
            <input type={f.type} value={form[f.key]} onChange={e=>set(f.key,e.target.value)}
              placeholder={f.placeholder} className={inputCls}/>
          </div>
        ))}

        {isSuperAdmin && form.role!=='superadmin' && (
          <div>
            <label className={labelCls}>Organización</label>
            <select value={form.orgId} onChange={e=>set('orgId',e.target.value)} disabled={!!lockedOrgId} className={inputCls}>
              <option value="">Selecciona organización</option>
              {orgs.filter(o=>lockedOrgId ? o.id===lockedOrgId : o.active!==false).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}

        {/* Vista previa */}
        {form.name && (
          <div className="bg-card border-2 border-ink rounded-md p-4 flex items-center gap-3">
            <div className="size-12 shrink-0 bg-ink text-paper flex items-center justify-center rounded-md" aria-hidden="true">
              <span className="font-cond-x font-black text-[28px] leading-none">{form.name.charAt(0).toUpperCase()}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[17px] leading-tight break-words">{form.name}</p>
              <p className="text-[14px] text-ink-2 truncate">{form.email||'—'}</p>
            </div>
            <span className="font-cond font-bold uppercase text-[13px] tracking-wide border-2 border-ink px-1.5 py-0.5">{ROLE_CFG[form.role].label}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mt-1">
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
