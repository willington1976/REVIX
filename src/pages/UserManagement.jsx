import { useState, useEffect } from 'react'
import { closeRow } from '../lib/motion'
import { Bone, Loading, SIX } from '../components/Skeletons'
import { getDocs, query, where, updateDoc } from 'firebase/firestore'
import { setOrgUserDisabled, deleteOrgUser } from '../lib/userAdmin'
import { usersCol, userDoc, orgsCol } from '../lib/paths'
import { useAuth } from '../contexts/AuthContext'
import { TopBar, AppFooter } from '../components/AppShell'
import NewUserForm from '../components/NewUserForm'
import { ROLE_CFG } from '../utils/roles'
import { plural } from '../utils/plural'
import { matchKey } from '../utils/normalize'
import { ActionButton, ConfirmSheet, EmptyState, ErrorNote, Icon, PlatePicture, Sheet, SheetAction, inputCls, labelCls } from '../components/ui'
import { errorText } from '../lib/errorText'
import { notDownloaded } from '../lib/offlineCache'

// Columnas de escritorio: encabezado y filas.
const COLS = 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_9rem_7rem] lg:gap-3 lg:items-center'

export default function UserManagement() {
  const { user, profile, orgId, orgName } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [sheet, setSheet] = useState(null) // user object for bottom sheet
  const [confirm, setConfirm] = useState(null) // { type: 'delete'|'disable'|'role'|'transfer', user, value }
  const [orgs, setOrgs] = useState([]) // solo superadmin
  const [actionError, setActionError] = useState('')
  const [search, setSearch] = useState('')

  const isSuperAdmin = profile?.role === 'superadmin'
  const isAdmin = profile?.role === 'admin' || isSuperAdmin

  useEffect(() => { loadUsers() }, [orgId])

  const loadUsers = async () => {
    setLoading(true); setLoadError('')
    const offline = 'Sin conexión: los usuarios todavía no se han descargado en este dispositivo'
    try {
      if (isSuperAdmin) {
        const [uSnap, oSnap] = await Promise.all([getDocs(usersCol()), getDocs(orgsCol())])
        if (notDownloaded(uSnap)) setLoadError(offline)
        setUsers(uSnap.docs.map(d=>({id:d.id,...d.data()})))
        setOrgs(oSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'')))
      } else if (orgId) {
        // El admin solo ve (y la regla solo le permite consultar) usuarios de su organización
        const uSnap = await getDocs(query(usersCol(), where('orgId','==',orgId)))
        if (notDownloaded(uSnap)) setLoadError(offline)
        setUsers(uSnap.docs.map(d=>({id:d.id,...d.data()})))
      }
    } catch (err) { setLoadError('No se pudieron cargar los usuarios: ' + errorText(err)) }
    setLoading(false)
  }

  const orgNameOf = (id) => orgs.find(o=>o.id===id)?.name || (id===orgId && orgName) || 'Organización sin nombre'

  // El admin solo gestiona inspectores; la regla real está en functions/users.js
  const canManage = (u) => u.id !== user?.uid && (isSuperAdmin || (isAdmin && u.role === 'inspector' && u.orgId === orgId))
  const done = () => { setConfirm(null); setSheet(null); loadUsers() }
  // La fila eliminada se cierra en vez de recargar la lista.
  const removed = (id) => {
    setConfirm(null); setSheet(null)
    closeRow(document.querySelector(`[data-row="${id}"]`), () => setUsers(p => p.filter(u => u.id !== id)))
  }
  const ask = (type, u, value) => { setSheet(null); setConfirm({ type, user:u, value }) }

  // Activar no es destructivo: va directo y, si falla, la hoja queda abierta con el mensaje.
  const handleActivate = async (u) => {
    setActionError('')
    try { await setOrgUserDisabled({ uid:u.id, disabled:false }) }
    catch (err) { setActionError('Error: '+errorText(err)); return }
    done()
  }

  // Cada acción destructiva con su hoja. Si run() falla, ConfirmSheet muestra el error.
  const confirmation = () => {
    const { type, user:u, value } = confirm
    return {
      delete: {
        title:`¿Eliminar a ${u.name}?`, confirmLabel:'Eliminar', requireText:'ELIMINAR',
        run:() => deleteOrgUser({ uid:u.id }),   // también borra la cuenta de Auth
        text:'Se eliminará su cuenta y ya no podrá entrar. Los informes que hizo se conservan.',
      },
      disable: {
        title:`¿Desactivar a ${u.name}?`, confirmLabel:'Desactivar',
        run:() => setOrgUserDisabled({ uid:u.id, disabled:true }),
        text:'No podrá entrar hasta que lo actives de nuevo.',
      },
      role: {
        title:`¿Cambiar el rol de ${u.name}?`, confirmLabel:'Cambiar rol',
        run:() => updateDoc(userDoc(u.id), { role:value }),
        text:`Pasará de ${ROLE_CFG[u.role]?.label} a ${ROLE_CFG[value]?.label} y cambiarán sus permisos.`,
      },
      transfer: {
        title:`¿Trasladar a ${u.name}?`, confirmLabel:'Trasladar',
        run:() => updateDoc(userDoc(u.id), { orgId:value }),
        text:`Pasará a ${orgNameOf(value)} y dejará de ver los datos de ${u.orgId ? orgNameOf(u.orgId) : 'la plataforma'}.`,
      },
    }[type]
  }
  const c = confirm && confirmation()

  const byOrg = (list) => list.reduce((acc,u) => {
    const k = u.orgId||'__none'
    if (!acc[k]) acc[k]=[]
    acc[k].push(u)
    return acc
  }, {})
  const q = matchKey(search)
  const shown = users.filter(u => matchKey(u.name).includes(q) || matchKey(u.email).includes(q))
  const grouped = byOrg(shown)
  const orgCount = Object.keys(byOrg(users)).length // el resumen cuenta todos, no solo los buscados

  if (showForm) return (
    <NewUserForm isSuperAdmin={isSuperAdmin} ownOrgId={orgId} orgs={orgs}
      onCancel={()=>setShowForm(false)} onCreated={()=>{ setShowForm(false); loadUsers() }}/>
  )

  // ── MAIN LIST ─────────────────────────────────────────
  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Gestión de usuarios" deskTitle="Usuarios"
        back
        right={
          <button onClick={()=>setShowForm(true)} aria-label="Nuevo usuario"
            className="size-12 shrink-0 flex items-center justify-center btn-primary pressable rounded-md">
            <Icon name="plus" size={24} />
          </button>
        }
      />

      {/* Resumen */}
      {!loadError && <div className="px-4 pt-3 pb-2 grid grid-cols-2 border-b border-border lg:max-w-[512px] lg:border-b-0">
        <div className="pb-2 pr-3 border-r border-border">
          {loading ? <Bone className="h-7 w-10" /> : <p className="font-title text-[28px] leading-none num">{users.filter(u=>u.active!==false).length}</p>}
          <p className="text-[15px] text-ink-2">{plural(users.filter(u=>u.active!==false).length, 'Usuario activo', 'Usuarios activos')}</p>
        </div>
        <div className="pb-2 pl-4">
          {loading ? <Bone className="h-7 w-10" /> : <p className="font-title text-[28px] leading-none num">{orgCount}</p>}
          <p className="text-[15px] text-ink-2">{plural(orgCount, 'Organización', 'Organizaciones')}</p>
        </div>
      </div>}

      <div className="px-4 py-2 lg:max-w-[512px]">
        <input type="search" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Buscar usuario"
          placeholder="Buscar nombre o correo..." autoComplete="off" spellCheck={false} className={inputCls}/>
      </div>

      {/* Lista de usuarios */}
      {loading ? (
        <Loading className="pt-4" onRetry={loadUsers}>
          <div className="list-card mx-4">
            {SIX.map(i => (
              <div key={i} className="border-b border-line px-4 py-3 lg:py-1 lg:min-h-[52px] flex items-center gap-3">
                <div className="size-10 lg:size-9 shrink-0 rounded-md bg-line" />
                <div className={`flex-1 min-w-0 flex flex-col gap-1.5 ${COLS}`}>
                  <Bone className="h-4 w-32" /><Bone className="h-4 w-48 max-w-full" /><Bone className="h-4 w-20" /><Bone className="hidden lg:block h-4 w-14" />
                </div>
                <div className="size-12 lg:size-11 shrink-0 rounded-md bg-line" />
              </div>
            ))}
          </div>
        </Loading>
      ) : loadError ? (
        <ErrorNote className="mx-4 mt-2">{loadError}</ErrorNote>
      ) : (
        <div>
          {Object.entries(grouped).map(([code, orgUsers]) => (
            <section key={code}>
              <h2 className="px-4 pt-4 pb-2 font-title text-[15px] text-ink-2">
                {code==='__none' ? 'Plataforma (sin organización)' : orgNameOf(code)}
              </h2>
              <div className="list-card mx-4">
              <div aria-hidden="true" className="hidden lg:flex gap-3 px-4 py-2 border-b border-line text-[13px] font-medium text-ink-2">
                <span className="w-9 shrink-0" />
                <span className={`flex-1 min-w-0 ${COLS}`}>{['Nombre','Correo','Rol','Estado'].map(h => <span key={h}>{h}</span>)}</span>
                <span className="w-11 shrink-0" />
              </div>
              {orgUsers.map(u => {
                const cfg = ROLE_CFG[u.role]||ROLE_CFG.inspector
                const isMe = u.id === user?.uid
                return (
                  <div key={u.id} data-row={u.id} className={`border-b border-line px-4 py-3 lg:py-1 lg:min-h-[52px] flex items-center gap-3 ${u.active===false ? 'bg-page' : 'bg-surface'}`}>
                    <div className="size-10 lg:size-9 shrink-0 bg-page border border-border flex items-center justify-center rounded-md" aria-hidden="true">
                      <span className="font-title text-[18px] leading-none">{u.name?.charAt(0)?.toUpperCase()||'?'}</span>
                    </div>
                    <div className={`flex-1 min-w-0 ${COLS}`}>
                      <p className="font-medium leading-tight truncate lg:whitespace-normal lg:break-words">
                        {u.name}{isMe && <span className="text-[14px] text-ink-2 font-normal"> (tú)</span>}
                      </p>
                      <p className="text-[14px] text-ink-2 truncate">{u.email}</p>
                      <div className="flex gap-2 mt-1 items-center lg:contents">
                        <span className="text-[13px] border border-border rounded-md px-1.5 leading-snug lg:justify-self-start">{cfg.label}</span>
                        {u.active===false && (
                          <span className="inline-flex items-center gap-1 text-[13px] font-medium text-red"><PlatePicture status="exp" className="size-4" /><span className="sentence">INACTIVO</span></span>
                        )}
                        {u.active!==false && <span className="hidden lg:inline text-[14px] text-ink-2">Activo</span>}
                      </div>
                    </div>
                    {canManage(u) && (
                      <button onClick={()=>{ setActionError(''); setSheet(u) }} aria-label={`Acciones de ${u.name}`}
                        className="size-12 lg:size-11 shrink-0 flex items-center justify-center bg-surface border border-border rounded-md">
                        <Icon name="more" size={24} />
                      </button>
                    )}
                    {!canManage(u) && <span aria-hidden="true" className="hidden lg:block size-11 shrink-0" />}
                  </div>
                )
              })}
              </div>
            </section>
          ))}
          {shown.length===0&&(
            <EmptyState art={false} title={users.length ? 'Sin resultados' : 'Sin usuarios registrados'} />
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
                    <button key={r} onClick={()=>!active && ask('role', sheet, r)} aria-pressed={active}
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
              <select onChange={e=>e.target.value&&ask('transfer', sheet, e.target.value)} value="" aria-label="Trasladar a otra organización" className={inputCls}>
                <option value="">Selecciona organización</option>
                {orgs.filter(o=>o.id!==sheet.orgId).map(o=>(
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Acciones */}
          <SheetAction icon={sheet.active===false ? 'check' : 'lock'} danger={sheet.active!==false} onClick={()=>sheet.active===false ? handleActivate(sheet) : ask('disable', sheet)}>
            {sheet.active===false?'Activar usuario':'Desactivar usuario'}
          </SheetAction>
          <SheetAction icon="trash" danger onClick={()=>ask('delete', sheet)}>
            Eliminar usuario
          </SheetAction>
          <SheetAction icon="x" className="text-ink-2" onClick={()=>setSheet(null)}>Cancelar</SheetAction>
        </Sheet>
      )}

      {c && (
        <ConfirmSheet key={confirm.type} title={c.title} confirmLabel={c.confirmLabel} requireText={c.requireText}
          onConfirm={async ()=>{ await c.run(); if (confirm.type==='delete') removed(confirm.user.id); else done() }} onCancel={()=>setConfirm(null)}>
          {confirm.type==='delete' && <p className="text-[15px] text-ink-2 break-words">{confirm.user.email}</p>}
          <p>{c.text}</p>
          {confirm.type==='delete' && confirm.user.active!==false && (
            <div>
              <p className="text-[15px] text-ink-2 mb-2">Si solo dejó de trabajar, es mejor desactivarlo.</p>
              <ActionButton onClick={()=>ask('disable', confirm.user)}>Desactivar en su lugar</ActionButton>
            </div>
          )}
        </ConfirmSheet>
      )}

      <AppFooter/>
    </div>
  )
}
