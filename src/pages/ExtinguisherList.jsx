import { useState, useEffect } from 'react'
import LoadingNote from '../components/LoadingNote'
import { getDocs, query, orderBy } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { worstStatus, LEVEL_LABEL } from '../utils/expiry'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TopBar } from '../components/AppShell'
import { ActionButton, BottomNav, EmptyState, ErrorNote, Icon, Num, PlatePicture, StatusPlate, inputCls } from '../components/ui'
import { formatDate } from '../utils/formatDate'
import { byPlaca } from '../utils/byPlaca'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'

// Estado de la fila: la placa solo aparece en las excepciones (por vencer y vencido).
const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due' }
function statusBadge(ext) {
  const w = worstStatus(ext)
  const showDetail = w.level==='vencido'||w.level==='critico'||w.level==='advertencia'
  return {level:w.level, label:LEVEL_LABEL[w.level], plate:LEVEL_PLATE[w.level], detail:showDetail?w.label:''}
}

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
  const isInspector = profile?.role === 'inspector'
  const sel = useSiteSelection()
  const [extinguishers, setExtinguishers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [params] = useSearchParams() // la alerta de Hoy entra con ?filter=expired
  const [filter, setFilter] = useState(() => FILTER_TABS.find(t => t.v === params.get('filter'))?.v ?? 'all')

  useEffect(() => {
    getDocs(query(extinguishersCol(orgId),orderBy('createdAt','desc')))
      .then(snap=>{setExtinguishers(snap.docs.map(d=>({id:d.id,...d.data()}))); setLoading(false)})
  }, [orgId])

  const filtered = extinguishers.filter(sel.matches).filter(e => {
    const q = search.toLowerCase()
    const match = e.serial?.toLowerCase().includes(q)||e.zone?.toLowerCase().includes(q)||e.type?.toLowerCase().includes(q)
    if (!match) return false
    if (filter==='all') return true
    const b = statusBadge(e)
    if (filter==='expired') return b.level==='vencido'
    if (filter==='warning') return b.level==='critico'||b.level==='advertencia'
    if (filter==='ok')      return b.level==='ok'||b.level==='none'
    return true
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

  const expired = extinguishers.filter(e=>statusBadge(e).level==='vencido').length
  const warning = extinguishers.filter(e=>['critico','advertencia'].includes(statusBadge(e).level)).length

  return (
    <div className="min-h-dvh bg-paper pb-nav">
      <TopBar title="Inventario de extintores"
        right={!isInspector && !readOnly && (
          <button onClick={()=>navigate('/extinguishers/new')} aria-label="Registrar extintor"
            className="size-14 shrink-0 flex items-center justify-center bg-red text-white rounded-md">
            <Icon name="plus" size={28} />
          </button>
        )}
      />

      {/* Resumen */}
      <div className="px-4 pt-3 pb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
        <span><b className="font-cond text-[24px] tabular-nums">{extinguishers.length}</b> {plural(extinguishers.length, 'registrado', 'registrados')}</span>
        {expired>0 && (
          <span className="inline-flex items-center gap-1.5 font-bold">
            <PlatePicture status="exp" className="size-5" />
            <b className="font-cond text-[24px] tabular-nums">{expired}</b> {plural(expired, 'vencido', 'vencidos')}
          </span>
        )}
        {warning>0 && (
          <span className="inline-flex items-center gap-1.5 font-bold">
            <PlatePicture status="due" className="size-5" />
            <b className="font-cond text-[24px] tabular-nums">{warning}</b> por vencer
          </span>
        )}
        {isInspector && (
          <span className="inline-flex items-center gap-1.5 text-ink-2 font-bold"><Icon name="eye" size={18} />Lectura</span>
        )}
      </div>

      {sel.multiple && (
        <div className="px-4 pb-2">
          <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} allowAll label=""/>
        </div>
      )}

      {/* Búsqueda */}
      <div className="px-4 pb-2">
        <div className="relative">
          <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2 pointer-events-none" />
          <input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Buscar"
            placeholder="Buscar serial, zona, tipo..." className={`${inputCls} pl-12`} />
        </div>
      </div>

      {/* Filtros */}
      <div className="flex border-b-2 border-ink px-1" role="tablist">
        {FILTER_TABS.map(t=>(
          <button key={t.v} role="tab" aria-selected={filter===t.v} onClick={()=>setFilter(t.v)}
            className={`relative flex-1 min-h-14 px-1 text-[15px] leading-tight ${filter===t.v ? 'font-extrabold text-ink' : 'text-ink-2'}`}>
            {t.l}
            {filter===t.v && <span aria-hidden="true" className="absolute inset-x-2 -bottom-0.5 h-[5px] bg-ink" />}
          </button>
        ))}
      </div>

      {canPrint && filtered.length>0 && (
        <div className="px-4 py-2 flex flex-col gap-2">
          <ErrorNote>{printError}</ErrorNote>
          <ActionButton variant="secondary" icon="download" onClick={downloadLabels} disabled={printing} className="!text-[17px]">
            {printing ? 'Generando PDF…' : 'Etiquetas QR (PDF)'}
          </ActionButton>
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <LoadingNote className="px-4 py-6 text-[16px] text-ink-2" label="Cargando inventario..." />
      ) : (
        <div>
          {filtered.map(ext => {
            const badge = statusBadge(ext)
            const Row = isInspector ? 'div' : 'button'
            return (
              <Row key={ext.id} {...(isInspector ? {} : { onClick:()=>navigate(`/extinguishers/${ext.id}`) })}
                className="w-full flex items-start gap-3 min-h-[72px] px-4 py-2.5 bg-card border-b border-rule text-left">
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-cond font-bold text-[22px] leading-tight tabular-nums">{ext.serial}</span>
                    {ext.placa && ext.placa !== ext.serial && <span className="num text-[14px] text-ink-2">#{ext.placa}</span>}
                  </div>
                  <p className="text-[15px] font-bold leading-tight">{ext.zone}</p>
                  <p className="text-[14px] text-ink-2 truncate">{ext.exactLocation}</p>
                  <p className="text-[14px] text-ink-2">{ext.type?.split(' ')[0]} · <Num>{`${ext.capacity} ${ext.capacityUnit}`}</Num></p>
                </div>
                <div className="shrink-0 text-right flex flex-col items-end gap-1">
                  {badge.plate
                    ? <StatusPlate status={badge.plate} label={badge.label} />
                    : badge.level==='none' && <span className="text-[14px] font-bold text-ink-2">{badge.label}</span>}
                  {badge.detail && <p className="text-[13px] font-bold"><Num>{badge.detail}</Num></p>}
                  {ext.expiryDate && <p className="num text-[15px] font-semibold">{formatDate(ext.expiryDate)}</p>}
                </div>
              </Row>
            )
          })}
          {filtered.length===0 && (
            <EmptyState title="Sin resultados" text="Intenta con otro término" />
          )}
        </div>
      )}
      <BottomNav />
    </div>
  )
}
