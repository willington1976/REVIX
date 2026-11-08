import { useState, useEffect } from 'react'
import { getDocs, query, where, updateDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { usersCol, userDoc, orgsCol } from '../lib/paths'
import { initializeApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, connectAuthEmulator } from 'firebase/auth'
import { firebaseConfig, USE_EMULATORS } from '../firebase'
import { useAuth } from '../contexts/AuthContext'
import { TopBar, AppFooter } from '../components/AppShell'
import { ActionButton, EmptyState, Icon, PlatePicture, Sheet, SheetAction, inputCls, labelCls } from '../components/ui'

// App secundaria solo para crear cuentas sin cerrar la sesión del admin. Misma configuración que la
// principal; en modo emuladores también apunta al emulador de Auth (nunca a producción).
const secondaryApp = initializeApp(firebaseConfig, 'secondary')
const secondaryAuth = getAuth(secondaryApp)
if (USE_EMULATORS) connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', { disableWarnings: true })

const ROLE_CFG = {
  superadmin: { label:'Super Admin' },
  admin:      { label:'Admin' },
  inspector:  { label:'Inspector' },
}

export default function UserManagement() {
  const { user, profile, orgId } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [creating, setCreating] = useState(false)
  const [sheet, setSheet] = useState(null) // user object for bottom sheet
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [orgs, setOrgs] = useState([]) // solo superadmin
  const EMPTY_FORM = { name:'', email:'', password:'', role:'inspector', orgId:'' }
  const [form, setForm] = useState(EMPTY_FORM)

  const isSuperAdmin = profile?.role === 'superadmin'
  const isAdmin = profile?.role === 'admin' || isSuperAdmin
  const [confirmDelete2, setConfirmDelete2] = useState(null)

  useEffect(() => { loadUsers() }, [orgId])

  const loadUsers = async () => {
    setLoading(true)
    try {
      if (isSuperAdmin) {
        const [uSnap, oSnap] = await Promise.all([getDocs(usersCol()), getDocs(orgsCol())])
        setUsers(uSnap.docs.map(d=>({id:d.id,...d.data()})))
        setOrgs(oSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'')))
      } else if (orgId) {
        // El admin solo ve (y la regla solo le permite consultar) usuarios de su organización
        const uSnap = await getDocs(query(usersCol(), where('orgId','==',orgId)))
        setUsers(uSnap.docs.map(d=>({id:d.id,...d.data()})))
      }
    } catch (err) { console.error(err) }
    setLoading(false)
  }

  const set = (k,v) => setForm(p=>({...p,[k]:v}))
  const orgNameOf = (id) => orgs.find(o=>o.id===id)?.name || id

  const handleCreate = async () => {
    // El admin siempre crea usuarios en SU organización y nunca superadmin.
    const targetRole = (!isSuperAdmin && form.role==='superadmin') ? 'inspector' : form.role
    const targetOrg = targetRole==='superadmin' ? null : (isSuperAdmin ? form.orgId : orgId)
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
      setShowForm(false)
      setForm(EMPTY_FORM)
      loadUsers()
    } catch(err) {
      alert(err.code==='auth/email-already-in-use' ? 'Correo ya registrado' : 'Error: '+err.message)
    } finally { setCreating(false) }
  }

  const handleTransfer = async (userId, newOrgId) => {
    await updateDoc(userDoc(userId), { orgId:newOrgId })
    setSheet(null); loadUsers()
  }

  const handleChangeRole = async (userId, newRole) => {
    await updateDoc(userDoc(userId), { role:newRole })
    setSheet(null); loadUsers()
  }

  const handleToggleActive = async (u) => {
    await updateDoc(userDoc(u.id), { active:!(u.active!==false) })
    setSheet(null); loadUsers()
  }

  const handleDeleteUser = async (u) => {
    await deleteDoc(userDoc(u.id))
    setConfirmDelete(null); setSheet(null); loadUsers()
  }

  const grouped = users.reduce((acc,u) => {
    const k = u.orgId||'__none'
    if (!acc[k]) acc[k]=[]
    acc[k].push(u)
    return acc
  }, {})

  // ── NEW USER FORM ─────────────────────────────────────
  if (showForm) return (
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title="Nuevo usuario" back/>
      <div className="px-4 py-5 flex flex-col gap-4">

        {/* Selector de rol */}
        <div>
          <p className={labelCls}>Rol</p>
          <div className={`grid gap-2 ${isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Rol">
            {[
              {v:'inspector',l:'Inspector'},
              {v:'admin',    l:'Admin'},
              ...(isSuperAdmin?[{v:'superadmin',l:'Super Admin'}]:[]),
            ].map(r => {
              const active = form.role===r.v
              return (
                <button key={r.v} role="radio" aria-checked={active} onClick={()=>set('role',r.v)}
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
            <select value={form.orgId} onChange={e=>set('orgId',e.target.value)} className={inputCls}>
              <option value="">Selecciona organización</option>
              {orgs.filter(o=>o.active!==false).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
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
          <ActionButton variant="secondary" onClick={()=>setShowForm(false)}>Cancelar</ActionButton>
          <ActionButton variant="primary" onClick={handleCreate} disabled={creating}>
            {creating?'Creando...':'Crear usuario'}
          </ActionButton>
        </div>
      </div>
      <AppFooter/>
    </div>
  )

  // ── MAIN LIST ─────────────────────────────────────────
  return (
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title="Gestión de usuarios"
        back
        right={
          <button onClick={()=>setShowForm(true)} aria-label="Nuevo usuario"
            className="size-14 shrink-0 flex items-center justify-center bg-red text-white rounded-md">
            <Icon name="plus" size={28} />
          </button>
        }
      />

      {/* Resumen */}
      <div className="px-4 pt-3 pb-2 grid grid-cols-2 border-b-2 border-ink">
        <div className="pb-2 pr-3 border-r border-ink">
          <p className="font-cond-x font-extrabold text-[40px] leading-none tabular-nums">{users.length}</p>
          <p className="text-[15px] text-ink-2">Usuarios activos</p>
        </div>
        <div className="pb-2 pl-4">
          <p className="font-cond-x font-extrabold text-[40px] leading-none tabular-nums">{Object.keys(grouped).length}</p>
          <p className="text-[15px] text-ink-2">Organizaciones</p>
        </div>
      </div>

      {/* Lista de usuarios */}
      {loading ? (
        <p className="px-4 py-6 text-[16px] text-ink-2" role="status">Cargando usuarios...</p>
      ) : (
        <div>
          {Object.entries(grouped).map(([code, orgUsers]) => (
            <section key={code}>
              <h2 className="px-4 pt-4 pb-1 font-cond font-bold text-[18px] border-b border-ink bg-paper">
                {code==='__none' ? 'Plataforma (sin organización)' : orgNameOf(code)}
              </h2>
              {orgUsers.map(u => {
                const cfg = ROLE_CFG[u.role]||ROLE_CFG.inspector
                const isMe = u.id === user?.uid
                return (
                  <div key={u.id} className={`bg-card border-b border-rule px-4 py-3 flex items-center gap-3 ${u.active===false ? 'opacity-70' : ''}`}>
                    <div className="size-12 shrink-0 bg-ink text-paper flex items-center justify-center rounded-md" aria-hidden="true">
                      <span className="font-cond-x font-black text-[26px] leading-none">{u.name?.charAt(0)?.toUpperCase()||'?'}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[17px] leading-tight truncate">
                        {u.name}{isMe && <span className="text-[14px] text-ink-2 font-normal"> (tú)</span>}
                      </p>
                      <p className="text-[14px] text-ink-2 truncate">{u.email}</p>
                      <div className="flex gap-2 mt-1 items-center">
                        <span className="font-cond font-bold uppercase text-[13px] tracking-wide border-2 border-ink px-1.5 leading-tight">{cfg.label}</span>
                        {u.active===false && (
                          <span className="inline-flex items-center gap-1 text-[13px] font-bold"><PlatePicture status="exp" className="size-4" />INACTIVO</span>
                        )}
                      </div>
                    </div>
                    {/* Acciones: solo admin y no sobre sí mismo */}
                    {isAdmin && !isMe && (
                      <button onClick={()=>setSheet(u)} aria-label={`Acciones de ${u.name}`}
                        className="size-14 shrink-0 flex items-center justify-center border-2 border-ink rounded-md">
                        <Icon name="more" size={28} strokeWidth={3} />
                      </button>
                    )}
                  </div>
                )
              })}
            </section>
          ))}
          {users.length===0&&!loading&&(
            <EmptyState art={false} title="Sin usuarios registrados" />
          )}
        </div>
      )}

      {/* Acciones del usuario */}
      {sheet && (
        <Sheet onClose={()=>setSheet(null)} title={sheet.name}
          subtitle={`${sheet.email} · ${sheet.orgId ? orgNameOf(sheet.orgId) : 'Plataforma'} · ${ROLE_CFG[sheet.role]?.label}`}>
          {/* Cambiar rol */}
          {isSuperAdmin && (
            <div className="px-4 py-3 border-t border-rule">
              <p className={labelCls}>Cambiar rol</p>
              <div className="grid grid-cols-3 gap-2">
                {['inspector','admin','superadmin'].map(r => {
                  const active = sheet.role===r
                  return (
                    <button key={r} onClick={()=>handleChangeRole(sheet.id,r)} aria-pressed={active}
                      className={`min-h-14 px-1 rounded-md border-2 border-ink font-cond font-bold uppercase text-[14px] tracking-wide ${active ? 'bg-ink text-paper' : 'bg-card text-ink'}`}>
                      {ROLE_CFG[r].label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Trasladar */}
          {isSuperAdmin && (
            <div className="px-4 py-3 border-t border-rule">
              <label className={labelCls}>Trasladar a otra organización</label>
              <select onChange={e=>e.target.value&&handleTransfer(sheet.id,e.target.value)} defaultValue="" className={inputCls}>
                <option value="">Selecciona organización</option>
                {orgs.filter(o=>o.id!==sheet.orgId).map(o=>(
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Acciones */}
          <SheetAction icon={sheet.active===false ? 'check' : 'lock'} onClick={()=>handleToggleActive(sheet)}>
            {sheet.active===false?'Activar usuario':'Desactivar usuario'}
          </SheetAction>
          {isSuperAdmin && (
            <SheetAction icon="trash" danger onClick={()=>{ setConfirmDelete(sheet); setSheet(null) }}>
              Eliminar usuario
            </SheetAction>
          )}
          <SheetAction icon="x" className="text-ink-2" onClick={()=>setSheet(null)}>Cancelar</SheetAction>
        </Sheet>
      )}

      {/* Confirmación de eliminación (solo se cierra con sus botones) */}
      {confirmDelete && (
        <Sheet onClose={()=>{}} title="Eliminar usuario">
          <div className="px-4 pb-1">
            <p className="text-[17px] mb-1">¿Eliminar a <b>{confirmDelete.name}</b>?</p>
            <p className="text-[15px] text-ink-2 mb-4">Esta acción es permanente. Los informes generados no se ven afectados.</p>
            <div className="grid grid-cols-2 gap-3">
              <ActionButton variant="secondary" onClick={()=>setConfirmDelete(null)}>Cancelar</ActionButton>
              <ActionButton variant="primary" onClick={()=>handleDeleteUser(confirmDelete)}>Eliminar</ActionButton>
            </div>
          </div>
        </Sheet>
      )}

      <AppFooter/>
    </div>
  )
}
