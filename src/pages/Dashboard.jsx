import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Link, useNavigate } from 'react-router-dom'
import { getDoc, getDocs, query, where } from 'firebase/firestore'
import { draftDoc, extinguishersCol, reportsCol, orgsCol } from '../lib/paths'
import { notDeleted } from '../utils/deleted'
import { loadPending } from '../lib/pendingInspection'
import { NO_INVENTORY } from '../lib/offlineCache'
import { useLive } from '../lib/liveQuery'
import { notifyExpiry } from '../lib/expiryNotification'
import { withTimeout } from '../lib/withTimeout'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useNotifications } from '../hooks/useNotifications'
import { useSiteSelection } from '../hooks/useSiteSelection'
import { useDesktop } from '../hooks/useDesktop'
import SiteSelect from '../components/SiteSelect'
import HoyDesktop from '../components/HoyDesktop'
import Skeletons, { Bone, Loading } from '../components/Skeletons'
import { ActionButton, DrawCheck, Icon, Odometer, SiteSelector, labelCls } from '../components/ui'
import { completedOn, coverage, daysLeftLabel, monthInfo, monthState, todayLabel } from '../utils/month'
import { enterProps, useFirstInSession } from '../lib/motion'
import { formatDate } from '../utils/dates'
import { inTab } from '../utils/inventoryTabs'
import { plural } from '../utils/plural'

const ROLE_LABEL = { superadmin:'Superadmin', admin:'Administrador', inspector:'Inspector' }

const STATUS_CARDS = [
  { tab:'expired', one:'Vencido', many:'Vencidos', icon:'alert', border:'border-red-line', color:'text-red-num' },
  { tab:'warning', one:'Por vencer', many:'Por vencer', icon:'clock', border:'border-yellow-line', color:'text-yellow-num' },
  { tab:'ok', one:'Al día', many:'Al día', icon:'check', border:'border-green-line', color:'text-green-num' },
]

// El chulo del mes completo se dibuja solo la primera vez que se ve ese mes en el dispositivo.
function DoneSeal({ storeKey }) {
  const [first] = useState(() => { try { return !localStorage.getItem(storeKey) } catch { return false } })
  useEffect(() => { try { localStorage.setItem(storeKey, '1') } catch { /* sin almacenamiento */ } }, [storeKey])
  return (
    <span className="size-8 shrink-0 rounded-full border border-green-line bg-green-soft text-green-num flex items-center justify-center">
      <DrawCheck size={18} strokeWidth={3} animate={first} />
    </span>
  )
}

export default function Dashboard() {
  const { user, profile, orgId, org, orgName, sitesLoading, isSuperAdmin, readOnly, setSupportOrgId } = useAuth()
  const navigate = useNavigate()
  const sel = useSiteSelection()
  const role = profile?.role || 'inspector'
  const [saved, setSaved] = useState({}) // inspección sin terminar: { orgId, local, cloud }
  const [orgList, setOrgList] = useState([])
  const [pickOrg, setPickOrg] = useState('')
  const noOrg = isSuperAdmin && !orgId
  const online = useOnlineStatus()
  const desktop = useDesktop()
  useNotifications(user?.uid)

  const { firstDay, lastDay } = monthInfo()
  const extLive = useLive(orgId && `ext:${orgId}`, () => extinguishersCol(orgId))
  const monthLive = useLive(orgId && `month:${orgId}:${firstDay}`,
    () => query(reportsCol(orgId), where('date','>=',firstDay), where('date','<=',lastDay)))

  // La inspección sin terminar (copia del dispositivo y drafts/{uid}) llega aparte: no frena la pantalla.
  useEffect(() => {
    if (!orgId || readOnly) return
    let alive = true
    const put = (key) => (value) => alive && setSaved(p => ({ ...(p.orgId === orgId ? p : { orgId }), [key]: value }))
    loadPending(orgId, user.uid).catch(() => null).then(put('local'))
    withTimeout(getDoc(draftDoc(orgId, user.uid)), 5000)
      .then(s => (s.exists() ? s.data() : null)).catch(() => null).then(put('cloud'))
    return () => { alive = false }
  }, [orgId])  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!noOrg) return
    getDocs(orgsCol()).then(snap => setOrgList(
      snap.docs.map(d=>({id:d.id,...d.data()})).filter(o=>o.active!==false)
        .sort((a,b)=>(a.name||'').localeCompare(b.name||''))
    )).catch(console.error)
  }, [noOrg])

  const month = monthInfo()
  const ready = !!orgId && !extLive.loading
  const data = ready ? {
    missing: extLive.missing || !!extLive.error,
    extinguishers: extLive.docs.filter(notDeleted),
    reports: monthLive.docs,
  } : null
  const counting = monthLive.loading || sitesLoading // sin informes del mes o sin sedes aún no hay cifra
  useEffect(() => {
    if (ready) notifyExpiry(data.extinguishers, orgName)
  }, [orgId, ready])  // eslint-disable-line react-hooks/exhaustive-deps
  // Sede de la tarjeta del mes: la elegida o, con varias, la primera.
  const siteId = sel.multiple ? sel.siteId || sel.sites[0].id : ''
  const ofSite = (id) => (e) => !sel.multiple || !id || e.siteId === id
  const progress = ready ? coverage(data.extinguishers, data.reports, ofSite(siteId)) : null

  // La copia del dispositivo es la más reciente (al pausar y sincronizar se borra); si no, la sesión guardada.
  const draft = ready && saved.orgId === orgId && [saved.local, saved.cloud].find(d => d?.inspected?.length)
  const draftSiteId = draft && (draft.siteId || data.extinguishers.find(e => e.id === draft.inspected[0].extinguisherId)?.siteId || '')
  const draftSite = draft && (sel.sites.find(s => s.id === draftSiteId) || (!sel.multiple && sel.sites[0]))

  const state = progress && !counting ? monthState(progress, month.daysLeft) : 'open'
  const completed = state === 'done' ? completedOn(data.extinguishers, data.reports, ofSite(siteId)) : null
  const left = progress ? progress.total - progress.done : 0
  const entering = useFirstInSession('enter:hoy', ready)
  const growing = useFirstInSession('bar:hoy', ready && !counting)

  const canInspect = ready && !readOnly && data.extinguishers.length > 0
  const subtitle = [org?.icaoCode, profile?.name?.trim().split(/\s+/)[0], ROLE_LABEL[role]].filter(Boolean).join(' · ')

  const newInspection = (
    <ActionButton variant="primary" size="lg" icon="scan" onClick={()=>navigate('/inspect')}>
      Nueva inspección
    </ActionButton>
  )

  return (
    <div className={`min-h-dvh flex flex-col bg-page ${canInspect ? 'pb-navbar' : 'pb-nav'} ${online ? '' : 'pt-10'}`}>

      <header className="px-4 pt-4 pb-3 bg-surface lg:bg-page border-b border-card">
        {desktop ? (<>
          <h1 className="page-title font-title leading-snug">Hoy</h1>
          <p className="text-[13px] text-ink-2">{todayLabel()}</p>
        </>) : (<>
          <h1 className="text-[17px] font-medium leading-snug min-h-6 break-words">{noOrg ? 'Plataforma' : orgName}</h1>
          <p className="text-[12px] text-ink-2">{subtitle}</p>
        </>)}
      </header>

      <main className="flex-1 px-4 pt-4">
        {/* Superadmin: elegir organización para el modo soporte (solo lectura) */}
        {noOrg ? (
          <div className="card p-4">
            <p className={labelCls}>Modo soporte, solo lectura</p>
            <SiteSelector label="" value={pickOrg} onChange={e=>setPickOrg(e.target.value)}>
              <option value="">Selecciona una organización</option>
              {orgList.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
            </SiteSelector>
            <ActionButton variant="primary" onClick={()=>pickOrg&&setSupportOrgId(pickOrg)} disabled={!pickOrg} className="mt-3">
              Entrar en modo soporte
            </ActionButton>
          </div>
        ) : !ready ? <Skeletons /> : data.missing ? (
          <div role="alert" className="alert-warn px-4 py-3 flex items-start gap-2.5">
            <Icon name="cloudoff" size={20} /><p className="font-medium">{NO_INVENTORY}</p>
          </div>
        ) : (
          // En escritorio: mes a la izquierda, estados a la derecha y "Continuar" debajo a todo el ancho.
          <>
          <div className="lg:grid lg:grid-cols-2 lg:gap-4">
            {data.extinguishers.length === 0 ? (
              <section className="card p-4 lg:col-span-2" aria-label="Sin extintores">
                <p className="font-medium">Aún no hay extintores registrados</p>
                <p className="text-[14px] text-ink-2 mt-1">
                  {role === 'admin' && !readOnly ? 'Regístralos en el Inventario para empezar a inspeccionar.' : 'Aparecerán en el Inventario cuando se registren.'}
                </p>
                <ActionButton as={Link} to="/extinguishers" variant="secondary" icon="ext" className="mt-3">Ir al Inventario</ActionButton>
              </section>
            ) : (
              <section {...enterProps(entering, 0)} className={`card ${state === 'done' ? 'border-green-line' : ''} px-4 py-(--hoy-pad) lg:flex lg:flex-col`} aria-label={`Inspección de ${month.name}`}>
                {state === 'done' ? (
                  <div className="flex items-center gap-2.5">
                    <DoneSeal key={`${siteId}${month.firstDay}`} storeKey={`revix:mes-completo:${orgId}:${siteId}:${month.firstDay.slice(0, 7)}`} />
                    <h2 className="font-medium text-green-ink">Inspección de {month.name} completa</h2>
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-medium">Inspección de {month.name}</h2>
                    <p className={`shrink-0 text-[12px] num ${state === 'last' ? 'text-yellow-num font-medium' : 'text-ink-2'}`}>{daysLeftLabel(month.daysLeft)}</p>
                  </div>
                )}
                <SiteSelect sites={sel.sites} value={siteId} onChange={sel.setSiteId} label="" />
                {counting ? (
                  <Loading><Bone className="h-11 w-1/3 mt-3" /><Bone className="h-2 mt-7" /></Loading>
                ) : (<>
                  <p className="mt-3 num text-ink-3">
                    <b className="font-title font-medium text-(length:--hoy-done) leading-none text-ink"><Odometer id={`${orgId}:done`} value={progress.done} /></b> <span className="text-[length:calc(var(--hoy-done)/2)]">/ <Odometer id={`${orgId}:total`} value={progress.total} /></span>
                  </p>
                  {state === 'last'
                    ? <p className="mt-1 text-[12px] text-yellow-num font-medium">{plural(left, 'Falta', 'Faltan')} <span className="num">{left}</span> {plural(left, 'equipo', 'equipos')} por inspeccionar</p>
                    : <p className="mt-1 text-[12px] text-ink-2">{plural(progress.total, 'equipo inspeccionado', 'equipos inspeccionados')} este mes</p>}
                  <div className="h-2 mt-(--hoy-bar-gap) rounded-xs bg-line overflow-hidden" role="progressbar" aria-label="Equipos inspeccionados este mes"
                    aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                    <div className={`h-full ${state === 'done' ? 'bg-green-num' : 'bg-ink'} ${growing ? 'bar-grow' : ''}`} style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                  </div>
                </>)}
                {state === 'done' && (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 mt-2 text-[12px] text-ink-2">
                    {completed && <p>Terminada el <span className="num">{formatDate(completed)}</span></p>}
                    <Link to={`/reports?mes=${month.firstDay.slice(0, 7)}`} className="ml-auto inline-flex items-center min-h-12 -my-3 underline underline-offset-4 text-ink">Ver informes del mes →</Link>
                  </div>
                )}
                {desktop && canInspect && <div className="mt-auto pt-4">{newInspection}</div>}
              </section>
            )}

            {draft && (
              <button {...enterProps(entering, 1)} type="button" aria-label="Continuar inspección" className="card pressable mt-3 lg:mt-0 lg:order-last lg:col-span-2 w-full p-4 flex items-center gap-3 text-left"
                onClick={()=>navigate('/inspect', { state: { resume: { siteId: draftSiteId } } })}>
                <Icon name="history" />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium">Continuar inspección</span>
                  <span className="block text-[14px] text-ink-2 num">
                    {draftSite ? `${draftSite.name} · ` : ''}{draft.inspected.length} de {coverage(data.extinguishers, [], ofSite(draftSiteId)).total} revisados
                  </span>
                </span>
                <Icon name="right" size={20} />
              </button>
            )}

            {data.extinguishers.length > 0 && (
              <section className="mt-(--hoy-section) lg:mt-0 lg:flex lg:flex-col" aria-label="Estado del inventario">
                <h2 className="text-[13px] font-medium mb-2 lg:sr-only">Estado del inventario</h2>
                <div className="grid gap-(--hoy-row-gap) lg:flex-1 lg:auto-rows-fr">
                  {STATUS_CARDS.map((s, i) => {
                    const n = data.extinguishers.filter(e => inTab(e, s.tab)).length
                    return (
                      <Link {...enterProps(entering, i + 2)} key={s.tab} to={`/extinguishers?filter=${s.tab}`}
                        className={`card ${s.border} pressable min-h-(--hoy-row) px-4 py-2 flex items-center gap-3`}>
                        <Icon name={s.icon} className={`size-(--hoy-icon) ${s.color}`} />
                        <span className="flex-1 min-w-0 text-[15px]">{plural(n, s.one, s.many)}</span>
                        <span className={`font-title text-(length:--hoy-num) leading-none ${s.color}`}><Odometer id={`${orgId}:${s.tab}`} value={n} /></span>
                        <Icon name="right" size={20} className="text-ink-3" />
                      </Link>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
          {desktop && data.extinguishers.length > 0 && (
            <HoyDesktop orgId={orgId} org={org} sites={sel.sites} extinguishers={data.extinguishers.filter(e => e.active !== false && ofSite(siteId)(e))} />
          )}
          </>
        )}
      </main>

      {/* Pegado sobre la barra de navegación: ocupa su sitio en el flujo, así que no tapa la última fila. */}
      {canInspect && !desktop && (
        <div data-bottom-action className="sticky above-nav bg-page px-3.5 py-3">
          {newInspection}
        </div>
      )}

      {/* Aviso sin conexión */}
      {!online && (
        <div role="alert" className="fixed inset-x-0 app-width z-[100] bg-page" style={{ top: 'var(--support-offset, 0px)' }}>
          <div className="alert-warn px-4 py-2 flex items-center gap-2 font-medium text-[14px]">
            <Icon name="cloudoff" size={18} />
            Sin conexión — trabajando en modo local
          </div>
        </div>
      )}

    </div>
  )
}
