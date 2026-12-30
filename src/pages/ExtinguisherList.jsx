import { useState, useEffect } from 'react'
import { closeRow, enterProps, useFirstInSession } from '../lib/motion'
import { Bone, Loading, SIX } from '../components/Skeletons'
import { NO_INVENTORY } from '../lib/offlineCache'
import { useLive } from '../lib/liveQuery'
import { query, orderBy } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { worstStatus, LEVEL_LABEL } from '../utils/expiry'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import PurgedList from '../components/PurgedList'
import { useAuth } from '../contexts/AuthContext'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { TopBar } from '../components/AppShell'
import { useDesktop } from '../hooks/useDesktop'
import { ActionButton, EmptyState, ErrorNote, Icon, Num, PlatePicture, StatusPlate, inputCls } from '../components/ui'
import { formatDate } from '../utils/dates'
import { inTab } from '../utils/inventoryTabs'
import { byPlaca } from '../utils/byPlaca'
import { matchKey } from '../utils/normalize'
import { notDeleted } from '../utils/deleted'
import { agentLabel, agentSearchTexts, capacityLabel } from '../utils/catalog'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'

// Estado de la fila: la placa solo aparece en las excepciones (por vencer y vencido).
const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due' }
function statusBadge(ext) {
  const w = worstStatus(ext)
  const showDetail = w.level==='vencido'||w.level==='critico'||w.level==='advertencia'
  return {level:w.level, label:LEVEL_LABEL[w.level], plate:LEVEL_PLATE[w.level], detail:showDetail?w.label:''}
}

// Columnas de escritorio: las comparten el encabezado y las filas.
const COLS = 'lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,1.1fr)_5.5rem_minmax(0,1.3fr)_7rem] lg:gap-3'

const FILTER_TABS = [
  {v:'all',      l:'Todos'},
  {v:'ok',       l:'Al día'},
  {v:'warning',  l:'Por vencer'},
  {v:'expired',  l:'Vencidos'},
]

export default function ExtinguisherList() {
  const { profile, orgId, readOnly } = useAuth()
  const canPrint = ['admin', 'superadmin'].includes(profile?.role) && !readOnly
  const [printing, setPrinting] = useState(false)
  const [printError, setPrintError] = useState('')
  const navigate = useNavigate()
  const desktop = useDesktop()
  const isAdmin = profile?.role === 'admin' && !readOnly
  const canRegister = ['admin', 'inspector'].includes(profile?.role) && !readOnly
  const canImport = ['admin', 'superadmin'].includes(profile?.role) // el superadmin, también en soporte
  const sel = useSiteSelection()
  const [search, setSearch] = useState('')
  const [params] = useSearchParams() // las tarjetas de Hoy entran con ?filter=
  const [filter, setFilter] = useState(() => FILTER_TABS.find(t => t.v === params.get('filter'))?.v ?? 'all')
  const purged = useLocation().state?.purged // recién eliminado para siempre desde su ficha
  const [showDeleted, setShowDeleted] = useState(!!purged) // vista "Eliminados", solo admin
  // El borrado definitivo vuelve aquí: su fila se muestra un instante y se cierra.
  const [ghost, setGhost] = useState(purged ?? null)
  const live = useLive(`ext-list:${orgId}`, () => query(extinguishersCol(orgId), orderBy('createdAt','desc')))
  const loading = live.loading && !ghost
  const loadError = live.error ? 'No se pudo cargar el inventario: ' + errorText(live.error) : live.missing && !ghost ? NO_INVENTORY : ''
  const extinguishers = ghost ? [...live.docs.filter(e => e.id !== ghost.id), ghost] : live.docs
  const entering = useFirstInSession('enter:inventario', !loading)

  useEffect(() => {
    if (loading || !purged) return
    closeRow(document.querySelector(`[data-row="${purged.id}"]`), () => setGhost(null))
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps

  const active = extinguishers.filter(notDeleted)
  const removed = extinguishers.length - active.length
  const deletedView = isAdmin && showDeleted
  const filtered = (deletedView ? extinguishers.filter(e => !notDeleted(e)) : active).filter(sel.matches).filter(e => {
    const q = matchKey(search)
    const match = [e.serial, e.placa, e.zone, ...agentSearchTexts(e.type)].some(v => matchKey(v).includes(q))
    if (!match) return false
    return deletedView || inTab(e, filter)
  }).sort(byPlaca)

  // Una etiqueta por extintor de la lista visible (búsqueda, filtro, sede y orden)
  const downloadLabels = async () => {
    setPrinting(true); setPrintError('')
    try {
      const { buildLabelsPDF } = await import('../utils/qrLabels')
      buildLabelsPDF(orgId, filtered).save('Etiquetas_QR.pdf')
    } catch (err) { setPrintError('No se pudo generar el PDF: ' + errorText(err)) }
    finally { setPrinting(false) }
  }

  const expired = active.filter(e=>inTab(e,'expired')).length
  const warning = active.filter(e=>inTab(e,'warning')).length

  // En el celular van sobre la lista; en escritorio, a la derecha del título.
  const actions = (
    <>
      {canPrint && !deletedView && filtered.length>0 && (
        <div className="px-4 py-2 flex flex-col gap-2 lg:p-0">
          <ErrorNote>{printError}</ErrorNote>
          <ActionButton variant="secondary" icon="download" onClick={downloadLabels} disabled={printing}>
            {printing ? 'Generando PDF…' : 'Etiquetas QR (PDF)'}
          </ActionButton>
        </div>
      )}
      {isAdmin && (
        <div className="px-4 py-2 lg:p-0">
          <ActionButton variant="secondary" icon={deletedView ? 'left' : 'trash'} onClick={()=>setShowDeleted(v => !v)}>
            {deletedView ? 'Volver al inventario' : 'Eliminados'}
          </ActionButton>
        </div>
      )}
      {canImport && !deletedView && (
        <div className="px-4 py-2 lg:p-0">
          <ActionButton variant="secondary" onClick={()=>navigate('/extinguishers/import')}>Importar</ActionButton>
        </div>
      )}
      {desktop && canRegister && !deletedView && (
        <ActionButton variant="primary" icon="plus" block={false} onClick={()=>navigate('/extinguishers/new')}>Registrar extintor</ActionButton>
      )}
    </>
  )

  return (
    <div className="min-h-dvh bg-page pb-nav">
      <TopBar title={deletedView ? 'Extintores eliminados' : 'Inventario de extintores'}
        deskTitle={deletedView ? undefined : 'Inventario'}
        right={desktop ? <div className="flex flex-wrap justify-end items-center gap-2 py-1 whitespace-nowrap">{actions}</div> : canRegister && (
          <ActionButton variant="primary" icon="plus" block={false} className="shrink-0 !min-h-10 h-10 !py-0 !px-3 !text-[14px]"
            aria-label="Registrar extintor" onClick={()=>navigate('/extinguishers/new')}>
            Registrar
          </ActionButton>
        )}
      />

      {/* Resumen */}
      <div className="px-4 pt-3 pb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
        {loading ? <Bone className="h-[30px] w-52" /> : loadError ? null : deletedView
          ? <span><b className="font-title text-[20px] num">{removed}</b> {plural(removed, 'eliminado', 'eliminados')}</span>
          : <span><b className="font-title text-[20px] num">{active.length}</b> {plural(active.length, 'registrado', 'registrados')}</span>}
        {!deletedView && expired>0 && (
          <span className="inline-flex items-center gap-1.5 font-medium text-red">
            <PlatePicture status="exp" />
            <b className="font-title text-[20px] num">{expired}</b> {plural(expired, 'vencido', 'vencidos')}
          </span>
        )}
        {!deletedView && warning>0 && (
          <span className="inline-flex items-center gap-1.5 font-medium text-yellow-ink">
            <PlatePicture status="due" />
            <b className="font-title text-[20px] num">{warning}</b> por vencer
          </span>
        )}
      </div>

      {/* En escritorio: buscador, pestañas y botones en una sola fila */}
      <div className="lg:flex lg:flex-wrap xl:flex-nowrap lg:items-center lg:gap-3 lg:px-4 lg:pb-3">
      {sel.multiple && (
        <div className="px-4 pb-2 lg:p-0">
          <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} allowAll label=""/>
        </div>
      )}

      {/* Búsqueda */}
      <div className="px-4 pb-2 lg:p-0 lg:basis-full xl:basis-0 xl:grow">
        <div className="relative">
          <Icon name="search" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
          <input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Buscar"
            placeholder="Buscar serial, zona, tipo..." className={`${inputCls} pl-11`} />
        </div>
      </div>

      {/* Filtros */}
      {!deletedView && <div className="flex border-b border-border px-1 lg:border-b-0 lg:w-[300px] xl:w-[360px]" role="tablist">
        {FILTER_TABS.map(t=>(
          <button key={t.v} role="tab" aria-selected={filter===t.v} onClick={()=>setFilter(t.v)}
            className={`tap relative flex-1 min-h-12 px-1 text-[15px] leading-tight ${filter===t.v ? 'font-medium text-ink' : 'text-ink-3'}`}>
            {t.l}
            {filter===t.v && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 bg-ink" />}
          </button>
        ))}
      </div>}

      {!desktop && actions}
      </div>

      {/* Encabezado de columnas, fijo bajo la barra superior */}
      {(loading || filtered.length > 0) && !loadError && (
        <div aria-hidden="true" className={`hidden ${COLS} sticky z-10 mx-4 px-4 py-2 bg-page border-b border-border text-[13px] font-medium text-ink-2`}
          style={{ top: 'calc(var(--support-offset, 0px) + 56px)' }}>
          {['Serial / placa','Zona','Ubicación','Tipo','Capacidad','Estado','Próx. recarga'].map(h => <span key={h} className={['Capacidad','Próx. recarga'].includes(h) ? 'text-right' : ''}>{h}</span>)}
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <Loading className="mt-2">
          <div className="list-card mx-4">
            {SIX.map(i => (
              <div key={i} className={`flex items-start gap-3 min-h-[72px] px-4 py-3 border-b border-line ${COLS} lg:items-center lg:min-h-[52px] lg:py-1`}>
                <div className="flex-1 min-w-0 flex flex-col gap-1.5 lg:contents">
                  <Bone className="h-5 w-24" /><Bone className="h-4 w-20" /><Bone className="h-4 w-40 lg:w-full" />
                  <Bone className="h-4 w-28 lg:w-full" /><Bone className="hidden lg:block h-4 w-12" />
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1.5 lg:contents">
                  <Bone className="h-5 w-20" /><Bone className="h-4 w-16" />
                </div>
              </div>
            ))}
          </div>
        </Loading>
      ) : loadError ? (
        <ErrorNote className="mx-4 mt-2">{loadError}</ErrorNote>
      ) : (
        <div className={filtered.length ? 'list-card mx-4 mt-2' : ''}>
          {filtered.map((ext, i) => {
            const badge = statusBadge(ext)
            return (
              <button key={ext.id} data-row={ext.id} {...enterProps(entering, i)} onClick={()=>navigate(`/extinguishers/${ext.id}`)}
                className={`w-full flex items-start gap-3 min-h-[72px] px-4 py-3 border-b border-line text-left ${COLS} lg:items-center lg:min-h-[52px] lg:py-1`}>
                <div className="flex-1 min-w-0 lg:contents">
                  <div className="flex items-baseline gap-2 lg:min-w-0 lg:flex-wrap lg:gap-y-0">
                    <span className="font-cond text-[20px] leading-tight">{ext.serial}</span>
                    {ext.placa && ext.placa !== ext.serial && <span className="num text-[14px] text-ink-3 lg:leading-tight">#{ext.placa}</span>}
                  </div>
                  <p className="text-[15px] font-medium leading-tight lg:break-words">{ext.zone}</p>
                  <p className="text-[14px] text-ink-2 truncate lg:whitespace-normal lg:break-words">{ext.exactLocation}</p>
                  <p className="text-[14px] text-ink-2 lg:contents"><span>{agentLabel(ext.type)}</span><span className="lg:hidden"> · </span><span className="lg:text-right"><Num>{capacityLabel(ext)}</Num></span></p>
                </div>
                <div className="shrink-0 text-right flex flex-col items-end gap-1 lg:contents">
                  <div className="flex flex-col items-end gap-1 empty:hidden lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-2 lg:gap-y-0 lg:empty:flex">
                  {badge.plate
                    ? <StatusPlate status={badge.plate} label={badge.label} />
                    : badge.level==='none' && <span className="sentence text-[14px] text-ink-2">{badge.label}</span>}
                  {badge.detail && <p className="text-[13px] text-ink-2"><Num>{badge.detail}</Num></p>}
                  </div>
                  <p className={`num text-[14px] lg:text-right ${ext.expiryDate ? '' : 'hidden lg:block'}`}>{formatDate(ext.expiryDate) || '—'}</p>
                </div>
              </button>
            )
          })}
          {filtered.length===0 && (deletedView && !search
            ? <p className="px-4 py-4 text-ink-2">No hay extintores eliminados que se puedan restaurar.</p>
            : <EmptyState title="Sin resultados" text="Intenta con otro término" />
          )}
        </div>
      )}
      {deletedView && <PurgedList orgId={orgId} />}
    </div>
  )
}
