import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Link, useNavigate } from 'react-router-dom'
import { getDoc, getDocs, query, where } from 'firebase/firestore'
import { draftDoc, extinguishersCol, reportsCol, orgsCol } from '../lib/paths'
import { loadInspection } from '../lib/inspectionStore'
import { notifyExpiry } from '../lib/expiryNotification'
import { withTimeout } from '../lib/withTimeout'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useNotifications } from '../hooks/useNotifications'
import { useSiteSelection } from '../hooks/useSiteSelection'
import { useDesktop } from '../hooks/useDesktop'
import SiteSelect from '../components/SiteSelect'
import { LoadingView, useLoadTimeout } from '../components/LoadingNote'
import { ActionButton, BottomNav, Icon, SiteSelector, labelCls } from '../components/ui'
import { coverage, daysLeftLabel, monthInfo } from '../utils/month'
import { inTab } from '../utils/inventoryTabs'
import { plural } from '../utils/plural'

const ROLE_LABEL = { superadmin:'Superadmin', admin:'Administrador', inspector:'Inspector' }

const STATUS_CARDS = [
  { tab:'expired', one:'Vencido', many:'Vencidos', icon:'alert', border:'border-red-line', color:'text-red-num' },
  { tab:'warning', one:'Por vencer', many:'Por vencer', icon:'clock', border:'border-yellow-line', color:'text-yellow-num' },
  { tab:'ok', one:'Al día', many:'Al día', icon:'check', border:'border-green-line', color:'text-green-num' },
]

// Marcadores del mismo tamaño que las tarjetas, para que la pantalla no salte al cargar.
function Skeletons() {
  const late = useLoadTimeout(true)
  return (
    <div role="status" aria-label="Cargando">
      <div aria-hidden="true" className="card px-4 py-(--hoy-pad)">
        <div className="h-6 w-2/3 rounded-xs bg-line" />
        <div className="h-11 w-1/3 mt-3 rounded-xs bg-line" />
        <div className="h-2 mt-7 rounded-xs bg-line" />
      </div>
      <div aria-hidden="true" className="h-5 w-1/2 mt-(--hoy-section) mb-2 rounded-xs bg-line" />
      <div aria-hidden="true" className="grid gap-(--hoy-row-gap)">
        {STATUS_CARDS.map(s => <div key={s.tab} className="h-(--hoy-row) rounded-xl bg-line" />)}
      </div>
      {late && <LoadingView className="mt-3 text-ink-2" timedOut onRetry={() => window.location.reload()} />}
    </div>
  )
}

export default function Dashboard() {
  const { user, profile, orgId, org, orgName, isSuperAdmin, readOnly, setSupportOrgId } = useAuth()
  const navigate = useNavigate()
  const sel = useSiteSelection()
  const role = profile?.role || 'inspector'
  const [data, setData] = useState(null) // { orgId, extinguishers, reports, local, cloud }
  const [orgList, setOrgList] = useState([])
  const [pickOrg, setPickOrg] = useState('')
  const noOrg = isSuperAdmin && !orgId
  const online = useOnlineStatus()
  const desktop = useDesktop()
  useNotifications(user?.uid)

  useEffect(() => {
    if (!orgId) return
    let alive = true
    const load = async () => {
      const { firstDay, lastDay } = monthInfo()
      // La inspección sin terminar usa lo que ya existe: la copia del dispositivo y drafts/{uid}.
      const [extSnap, reportsSnap, local, cloud] = await Promise.all([
        getDocs(extinguishersCol(orgId)),
        getDocs(query(reportsCol(orgId), where('date','>=',firstDay), where('date','<=',lastDay))),
        readOnly ? null : loadInspection(orgId, user.uid).catch(() => null),
        readOnly ? null : withTimeout(getDoc(draftDoc(orgId, user.uid)), 5000)
          .then(s => (s.exists() ? s.data() : null)).catch(() => null),
      ])
      if (!alive) return
      const extinguishers = extSnap.docs.map(d => ({ id:d.id, ...d.data() }))
      setData({ orgId, extinguishers, reports: reportsSnap.docs.map(d => d.data()), local, cloud })
      notifyExpiry(extinguishers, orgName)
    }
    load().catch(console.error)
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
  const ready = data && data.orgId === orgId
  // Sede de la tarjeta del mes: la elegida o, con varias, la primera.
  const siteId = sel.multiple ? sel.siteId || sel.sites[0].id : ''
  const ofSite = (id) => (e) => !sel.multiple || !id || e.siteId === id
  const progress = ready ? coverage(data.extinguishers, data.reports, ofSite(siteId)) : null

  // La copia del dispositivo es la más reciente (al pausar y sincronizar se borra); si no, la sesión guardada.
  const draft = ready && [data.local, data.cloud].find(d => d?.inspected?.length)
  const draftSiteId = draft && (draft.siteId || data.extinguishers.find(e => e.id === draft.inspected[0].extinguisherId)?.siteId || '')
  const draftSite = draft && (sel.sites.find(s => s.id === draftSiteId) || (!sel.multiple && sel.sites[0]))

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
        <h1 className="text-[17px] font-medium leading-snug min-h-6 break-words">{noOrg ? 'Plataforma' : orgName}</h1>
        <p className="text-[12px] text-ink-2">{subtitle}</p>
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
        ) : !ready ? <Skeletons /> : (
          // En escritorio: mes a la izquierda, estados a la derecha y "Continuar" debajo a todo el ancho.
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
              <section className="card px-4 py-(--hoy-pad) lg:flex lg:flex-col" aria-label={`Inspección de ${month.name}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-medium">Inspección de {month.name}</h2>
                  <p className="shrink-0 text-[12px] text-ink-2 num">{daysLeftLabel(month.daysLeft)}</p>
                </div>
                <SiteSelect sites={sel.sites} value={siteId} onChange={sel.setSiteId} label="" />
                <p className="mt-3 num text-ink-3">
                  <b className="font-title font-medium text-(length:--hoy-done) leading-none text-ink">{progress.done}</b> <span className="text-[length:calc(var(--hoy-done)/2)]">/ {progress.total}</span>
                </p>
                <p className="mt-1 text-[12px] text-ink-2">{plural(progress.total, 'equipo inspeccionado', 'equipos inspeccionados')} este mes</p>
                <div className="h-2 mt-(--hoy-bar-gap) rounded-xs bg-line overflow-hidden" role="progressbar" aria-label="Equipos inspeccionados este mes"
                  aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                  <div className="h-full bg-ink" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                </div>
                {desktop && canInspect && <div className="mt-auto pt-4">{newInspection}</div>}
              </section>
            )}

            {draft && (
              <button type="button" aria-label="Continuar inspección" className="card pressable mt-3 lg:mt-0 lg:order-last lg:col-span-2 w-full p-4 flex items-center gap-3 text-left"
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
                  {STATUS_CARDS.map(s => {
                    const n = data.extinguishers.filter(e => inTab(e, s.tab)).length
                    return (
                      <Link key={s.tab} to={`/extinguishers?filter=${s.tab}`}
                        className={`card ${s.border} pressable min-h-(--hoy-row) px-4 py-2 flex items-center gap-3`}>
                        <Icon name={s.icon} className={`size-(--hoy-icon) ${s.color}`} />
                        <span className="flex-1 min-w-0 text-[15px]">{plural(n, s.one, s.many)}</span>
                        <span className={`font-title text-(length:--hoy-num) leading-none ${s.color}`}>{n}</span>
                        <Icon name="right" size={20} className="text-ink-3" />
                      </Link>
                    )
                  })}
                </div>
              </section>
            )}
          </div>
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

      <BottomNav />
    </div>
  )
}
