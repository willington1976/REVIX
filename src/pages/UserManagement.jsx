import { useState, useEffect } from 'react'
import LoadingNote from '../components/LoadingNote'
import { getDocs, query, where, updateDoc } from 'firebase/firestore'
import { setOrgUserDisabled, deleteOrgUser } from '../lib/userAdmin'
import { usersCol, userDoc, orgsCol } from '../lib/paths'
import { useAuth } from '../contexts/AuthContext'
import { TopBar, AppFooter } from '../components/AppShell'
import NewUserForm from '../components/NewUserForm'
import { ROLE_CFG } from '../utils/roles'
import { plural } from '../utils/plural'
import { ActionButton, EmptyState, ErrorNote, Icon, PlatePicture, Sheet, SheetAction, inputCls, labelCls } from '../components/ui'
import { errorText } from '../lib/errorText'

export default function UserManagement() {
  const { user, profile, orgId, orgName } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [sheet, setSheet] = useState(null) // user object for bottom sheet
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [orgs, setOrgs] = useState([]) // solo superadmin
  const [actionError, setActionError] = useState('')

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

  const orgNameOf = (id) => orgs.find(o=>o.id===id)?.name || (id===orgId && orgName) || 'Organización sin nombre'

  // Si la acción falla, la hoja queda abierta con el mensaje.
  const run = async (action) => {
    setActionError('')
    try { await action() }
    catch (err) { setActionError('Error: '+errorText(err)); return }
    setConfirmDelete(null); setSheet(null); loadUsers()
  }
  const handleTransfer = (userId, newOrgId) => run(() => updateDoc(userDoc(userId), { orgId:newOrgId }))
  const handleChangeRole = (userId, newRole) => run(() => updateDoc(userDoc(userId), { role:newRole }))
  // El admin solo gestiona inspectores; la regla real está en functions/users.js
  const canManage = (u) => u.id !== user?.uid && (isSuperAdmin || (isAdmin && u.role === 'inspector' && u.orgId === orgId))
  const handleToggleActive = (u) => run(() => setOrgUserDisabled({ uid:u.id, disabled: u.active!==false }))
  const handleDeleteUser = (u) => run(() => deleteOrgUser({ uid:u.id }))   // también borra la cuenta de Auth

  const grouped = users.reduce((acc,u) => {
    const k = u.orgId||'__none'
    if (!acc[k]) acc[k]=[]
    acc[k].push(u)
    return acc
  }, {})

  if (showForm) return (
    <NewUserForm isSuperAdmin={isSuperAdmin} ownOrgId={orgId} orgs={orgs}
      onCancel={()=>setShowForm(false)} onCreated={()=>{ setShowForm(false); loadUsers() }}/>
  )

  // ── MAIN LIST ─────────────────────────────────────────
  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Gestión de usuarios"
        back
        right={
          <button onClick={()=>setShowForm(true)} aria-label="Nuevo usuario"
            className="size-12 shrink-0 flex items-center justify-center bg-ink text-white rounded-md">
            <Icon name="plus" size={24} />
          </button>
        }
      />

      {/* Resumen */}
      <div className="px-4 pt-3 pb-2 grid grid-cols-2 border-b border-border">
        <div className="pb-2 pr-3 border-r border-border">
          <p className="font-title text-[28px] leading-none num">{users.filter(u=>u.active!==false).length}</p>
          <p className="text-[15px] text-ink-2">{plural(users.filter(u=>u.active!==false).length, 'Usuario activo', 'Usuarios activos')}</p>
        </div>
        <div className="pb-2 pl-4">
          <p className="font-title text-[28px] leading-none num">{Object.keys(grouped).length}</p>
          <p className="text-[15px] text-ink-2">{plural(Object.keys(grouped).length, 'Organización', 'Organizaciones')}</p>
        </div>
      </div>

      {/* Lista de usuarios */}
      {loading ? (
        <LoadingNote className="px-4 py-6 text-[16px] text-ink-2" label="Cargando usuarios..." onRetry={loadUsers} />
      ) : (
        <div>
          {Object.entries(grouped).map(([code, orgUsers]) => (
            <section key={code}>
              <h2 className="px-4 pt-4 pb-2 font-title text-[15px] text-ink-2 border-b border-border bg-page">
                {code==='__none' ? 'Plataforma (sin organización)' : orgNameOf(code)}
              </h2>
              {orgUsers.map(u => {
                const cfg = ROLE_CFG[u.role]||ROLE_CFG.inspector
                const isMe = u.id === user?.uid
                return (
                  <div key={u.id} className={`border-b border-line px-4 py-3 flex items-center gap-3 ${u.active===false ? 'bg-page' : 'bg-surface'}`}>
                    <div className="size-10 shrink-0 bg-page border border-border flex items-center justify-center rounded-md" aria-hidden="true">
                      <span className="font-title text-[18px] leading-none">{u.name?.charAt(0)?.toUpperCase()||'?'}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium leading-tight truncate">
                        {u.name}{isMe && <span className="text-[14px] text-ink-2 font-normal"> (tú)</span>}
                      </p>
                      <p className="text-[14px] text-ink-2 truncate">{u.email}</p>
                      <div className="flex gap-2 mt-1 items-center">
                        <span className="text-[13px] border border-border rounded-md px-1.5 leading-snug">{cfg.label}</span>
                        {u.active===false && (
                          <span className="inline-flex items-center gap-1 text-[13px] font-medium text-red"><PlatePicture status="exp" className="size-4" /><span className="sentence">INACTIVO</span></span>
                        )}
                      </div>
                    </div>
                    {canManage(u) && (
                      <button onClick={()=>{ setActionError(''); setSheet(u) }} aria-label={`Acciones de ${u.name}`}
                        className="size-12 shrink-0 flex items-center justify-center bg-surface border border-border rounded-md">
                        <Icon name="more" size={24} />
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
          <ErrorNote className="mx-4 mb-3">{actionError}</ErrorNote>

          {/* Cambiar rol */}
          {isSuperAdmin && (
            <div className="px-4 py-3 border-t border-line">
              <p className={labelCls}>Cambiar rol</p>
              <div className="grid grid-cols-3 gap-2">
                {['inspector','admin','superadmin'].map(r => {
                  const active = sheet.role===r
                  return (
                    <button key={r} onClick={()=>handleChangeRole(sheet.id,r)} aria-pressed={active}
                      className={`min-h-12 px-1 rounded-md border font-medium text-[14px] ${active ? 'bg-ink border-ink text-white' : 'bg-surface border-border text-ink'}`}>
                      {ROLE_CFG[r].label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Trasladar */}
          {isSuperAdmin && (
            <div className="px-4 py-3 border-t border-line">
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
          <SheetAction icon={sheet.active===false ? 'check' : 'lock'} danger={sheet.active!==false} onClick={()=>handleToggleActive(sheet)}>
            {sheet.active===false?'Activar usuario':'Desactivar usuario'}
          </SheetAction>
          <SheetAction icon="trash" danger onClick={()=>{ setConfirmDelete(sheet); setSheet(null) }}>
            Eliminar usuario
          </SheetAction>
          <SheetAction icon="x" className="text-ink-2" onClick={()=>setSheet(null)}>Cancelar</SheetAction>
        </Sheet>
      )}

      {/* Confirmación de eliminación (solo se cierra con sus botones) */}
      {confirmDelete && (
        <Sheet onClose={()=>{}} title="Eliminar usuario">
          <div className="px-4 pb-1">
            <p>¿Eliminar a <b>{confirmDelete.name}</b>?</p>
            <p className="text-[15px] text-ink-2 mb-3 break-words">{confirmDelete.email}</p>
            <p className="mb-3">Se eliminará su cuenta y ya no podrá entrar. Los informes que hizo se conservan.</p>
            {confirmDelete.active!==false && (
              <div className="mb-4">
                <p className="text-[15px] text-ink-2 mb-2">Si solo dejó de trabajar, es mejor desactivarlo.</p>
                <ActionButton onClick={()=>handleToggleActive(confirmDelete)}>Desactivar en su lugar</ActionButton>
              </div>
            )}
            <ErrorNote className="mb-3">{actionError}</ErrorNote>
            <div className="grid grid-cols-2 gap-3">
              <ActionButton variant="secondary" onClick={()=>setConfirmDelete(null)}>Cancelar</ActionButton>
              <ActionButton variant="danger" onClick={()=>handleDeleteUser(confirmDelete)}>Eliminar</ActionButton>
            </div>
          </div>
        </Sheet>
      )}

      <AppFooter/>
    </div>
  )
}
