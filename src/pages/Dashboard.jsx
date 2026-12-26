import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { getDocs, query, where, orderBy } from 'firebase/firestore'
import { extinguishersCol, reportsCol, orgsCol } from '../lib/paths'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import AlertsBanner from '../components/AlertsBanner'
import { useNotifications } from '../hooks/useNotifications'
import { ActionButton, BottomNav, Icon, Num, PlatePicture, SiteSelector, labelCls } from '../components/ui'
import { formatDate } from '../utils/formatDate'
import { plural } from '../utils/plural'
import LoadingNote from '../components/LoadingNote'

const ROLE_LABEL = { superadmin:'Super Admin', admin:'Administrador', inspector:'Inspector' }

export default function Dashboard() {
  const { user, profile, orgId, orgName, isSuperAdmin, readOnly, setSupportOrgId } = useAuth()
  const navigate = useNavigate()
  const role = profile?.role || 'inspector'
  const [stats, setStats] = useState(null)
  const [loadingStats, setLoadingStats] = useState(true)
  const [orgList, setOrgList] = useState([])
  const [pickOrg, setPickOrg] = useState('')
  const noOrg = isSuperAdmin && !orgId
  const online = useOnlineStatus()
  useNotifications(user?.uid)

  useEffect(() => {
    const load = async () => {
      if (!orgId) { setLoadingStats(false); return }
      try {
        const now = new Date()
        const y = now.getFullYear(), m = now.getMonth()
        const firstDay = `${y}-${String(m+1).padStart(2,'0')}-01`
        const lastDay  = `${y}-${String(m+1).padStart(2,'0')}-${new Date(y,m+1,0).getDate()}`
        const extSnap = await getDocs(extinguishersCol(orgId))
        const reportsSnap = await getDocs(query(
          reportsCol(orgId),
          where('date','>=',firstDay), where('date','<=',lastDay), orderBy('date','desc')
        ))
        if (reportsSnap.empty) {
          setStats({ total:extSnap.size, ok:0, nov:0, insp:0, sinInspeccion:true })
        } else {
          let ok=0, nov=0; const ids=new Set()
          reportsSnap.docs.forEach(d=>{
            const r=d.data(); ok+=r.totalOk||0; nov+=r.totalNovedad||0
            ;(r.items||[]).forEach(i=>ids.add(i.extinguisherId))
          })
          setStats({
            total:extSnap.size, ok, nov, insp:ids.size, sinInspeccion:false,
            pct:extSnap.size>0?Math.round((ids.size/extSnap.size)*100):0,
            ultima:reportsSnap.docs[0].data().date,
            inspector:reportsSnap.docs[0].data().inspectorName,
          })
        }
      } catch(e){console.error(e)} finally {setLoadingStats(false)}
    }
    load()
  }, [orgId])

  useEffect(() => {
    if (!noOrg) return
    getDocs(orgsCol()).then(snap => setOrgList(
      snap.docs.map(d=>({id:d.id,...d.data()})).filter(o=>o.active!==false)
        .sort((a,b)=>(a.name||'').localeCompare(b.name||''))
    )).catch(console.error)
  }, [noOrg])

  const orgActions = [
    { label:'Organizaciones', sub:'Crear y gestionar clientes', icon:'users', path:'/organizations' },
    { label:'Usuarios', sub:'Gestión de acceso', icon:'users', path:'/users' },
  ]
  const adminActions = noOrg ? orgActions : [
    ...(readOnly ? [] : [{ label:'Nueva inspección', sub:'Escanear extintores', icon:'scan', path:'/inspect', primary:true }]),
    ...(readOnly ? [] : [{ label:'Registrar extintor', sub:'Añadir equipo + QR', icon:'plus', path:'/extinguishers/new' }]),
    ...(readOnly ? [] : [{ label:'Usuarios', sub:'Gestión de acceso', icon:'users', path:'/users' }]),
    ...(role==='admin' ? [{ label:'Organización y sedes', sub:'Datos, logo, sedes y zonas', icon:'building', path:'/sites' }] : []),
    ...(role==='superadmin'?[{ label:'Organizaciones', sub:'Crear y gestionar clientes', icon:'users', path:'/organizations' }]:[]),
  ]

  const inspectorActions = [
    { label:'Nueva inspección', sub:'Escanear extintores', icon:'scan', path:'/inspect', primary:true },
  ]

  const actions = role==='inspector' ? inspectorActions : adminActions
  const mes = new Date().toLocaleDateString('es-CO',{month:'long',year:'numeric'})

  return (
    <div className="min-h-dvh bg-paper pb-nav">

      {/* Encabezado */}
      <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-3 border-b border-rule">
        <div className="min-w-0 py-1">
          <p className="font-cond-x font-extrabold text-[30px] leading-none break-words">{profile?.name}</p>
          <p className="text-[14px] text-ink-2 mt-1.5">
            {ROLE_LABEL[role]}, <span className="font-bold text-ink">{noOrg ? 'Plataforma' : orgName}</span>
          </p>
        </div>
      </div>

      {/* Alertas de vencimiento */}
      <div className="px-4 pt-3">
        <AlertsBanner/>
      </div>

      {/* Superadmin: elegir organización para el modo soporte (solo lectura) */}
      {noOrg && (
        <div className="mx-4 mt-3 bg-card border-2 border-ink rounded-md p-4">
          <p className={labelCls}>Modo soporte, solo lectura</p>
          <SiteSelector label="" value={pickOrg} onChange={e=>setPickOrg(e.target.value)}>
            <option value="">Selecciona una organización</option>
            {orgList.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
          </SiteSelector>
          <ActionButton variant="primary" onClick={()=>pickOrg&&setSupportOrgId(pickOrg)} disabled={!pickOrg} className="mt-3">
            Entrar en modo soporte
          </ActionButton>
        </div>
      )}

      {/* Parte del mes */}
      {!noOrg && (
        <section className="px-4 pt-4" aria-label="Estado del mes">
          <div className="flex items-baseline justify-between">
            <p className="text-[15px] text-ink-2">Estado del mes</p>
            <p className="text-[15px] font-bold first-letter:uppercase"><Num>{mes}</Num></p>
          </div>

          {(loadingStats || !stats) ? (
            <LoadingNote className="mt-3 text-[16px] text-ink-2" label="Cargando estado del mes..." />
          ) : stats?.sinInspeccion ? (
            <div className="mt-3">
              <div className="flex items-center gap-2.5 border-2 border-ink bg-yellow rounded-md px-3 py-2.5 font-bold">
                <Icon name="alert" /> Sin inspecciones este mes
              </div>
              <p className="mt-2 text-[16px]"><Num>{`${stats.total}`}</Num> {plural(stats.total, 'equipo registrado', 'equipos registrados')}</p>
            </div>
          ) : (
            <>
              <div className="flex items-end gap-3 mt-1">
                <span className="font-cond-x font-extrabold text-[104px] leading-[.8] tracking-[-.02em] tabular-nums">
                  {stats.pct}<span className="text-[48px] align-top relative top-1 ml-0.5">%</span>
                </span>
                <span className="pb-1 text-[16px] text-ink-2">cobertura</span>
              </div>
              <div className="h-[30px] mt-4 border-2 border-ink bg-card p-0.5" role="img"
                aria-label={`Cobertura del mes: ${stats.pct}%`}>
                <div className={`h-full ${stats.pct===100 ? 'bg-green' : 'bg-ink'}`} style={{width:`${stats.pct}%`}}/>
              </div>
              <div className="grid grid-cols-2 gap-x-5 mt-2">
                {[
                  { l:'Total', v:stats.total, pic:<Icon name="ext" size={18}/> },
                  { l:'Revisados', v:stats.insp, pic:<Icon name="today" size={18}/> },
                  { l:'OK', v:stats.ok, pic:<PlatePicture status="ok" className="size-[18px]"/> },
                  { l:'Novedad', v:stats.nov, pic:<PlatePicture status="nov" className="size-[18px]"/> },
                ].map(s=>(
                  <div key={s.l} className="flex items-center gap-2 min-h-10 border-b border-grid text-[15px]">
                    {s.pic}{s.l}
                    <b className="ml-auto font-cond text-[20px] tabular-nums">{s.v}</b>
                  </div>
                ))}
              </div>
              {stats.ultima && (
                <p className="mt-3 text-[14px] text-ink-2">
                  Última: <Num>{formatDate(stats.ultima)}</Num>, {stats.inspector}
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* Acciones */}
      <section className="pt-5" aria-label="Acciones">
        {actions.filter(a=>a.primary).map(a=>(
          <div key={a.path} className="px-4 mb-4">
            <ActionButton variant="primary" size="lg" icon={a.icon} onClick={()=>navigate(a.path)}>
              {a.label}
            </ActionButton>
            <p className="mt-1.5 text-center text-[14px] text-ink-2">{a.sub}</p>
          </div>
        ))}
        {actions.some(a=>!a.primary) && <p className="px-4 pb-1 font-cond font-bold text-[20px] border-b-2 border-ink">Acciones</p>}
        {actions.filter(a=>!a.primary).map(a=>(
          <button key={a.path} onClick={()=>navigate(a.path)}
            className="w-full min-h-16 px-4 flex items-center gap-3.5 text-left bg-card border-b border-rule">
            <Icon name={a.icon} />
            <span className="flex-1 min-w-0">
              <span className="block font-bold text-[17px] leading-tight">{a.label}</span>
              <span className="block text-[14px] text-ink-2"><Num>{a.sub}</Num></span>
            </span>
            <Icon name="right" className="text-ink-2" />
          </button>
        ))}
      </section>

      {/* Aviso sin conexión */}
      {!online && (
        <div role="alert" className="fixed inset-x-0 z-[100] bg-yellow text-ink border-b-2 border-ink px-4 py-2 flex items-center gap-2 font-bold text-[14px]"
          style={{ top: 'var(--support-offset, 0px)' }}>
          <Icon name="cloudoff" size={18} />
          Sin conexión — trabajando en modo local
        </div>
      )}

      <BottomNav />
    </div>
  )
}
