import { useState, Fragment } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Bone, Loading, SIX } from '../components/Skeletons'
import { useLive } from '../lib/liveQuery'
import { query, orderBy } from 'firebase/firestore'
import { reportsCol } from '../lib/paths'
import { reportTitle } from '../utils/reportMeta'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { useAuth } from '../contexts/AuthContext'
import { reportBranding } from '../lib/templates'
import { TopBar } from '../components/AppShell'
import { DrawCheck, EmptyState, ErrorNote, Icon, Num, PlatePicture, SiteSelector } from '../components/ui'
import { formatDate, todayKey } from '../utils/dates'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'

// Columnas de escritorio: encabezado y filas.
const COLS = 'lg:grid lg:grid-cols-[9rem_9rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-3 lg:items-center'

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export default function Reports() {
  const { orgId, org } = useAuth()
  const sel = useSiteSelection()
  const location = useLocation()
  const closed = location.state?.closed // recién emitido desde la inspección
  const [params, setParams] = useSearchParams()
  const mes = /^\d{4}-\d{2}$/.test(params.get('mes')) ? params.get('mes') : '' // 'AAAA-MM' o todos
  const live = useLive(`reports:${orgId}`, () => query(reportsCol(orgId),orderBy('createdAt','desc')))
  const reports = [...live.docs].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))
  const loading = live.loading
  const loadError = live.error ? 'No se pudieron cargar los informes: ' + errorText(live.error)
    : live.missing ? 'Sin conexión: los informes todavía no se han descargado en este dispositivo' : ''
  const [toggled, setToggled] = useState({}) // los años anteriores empiezan plegados
  const isCollapsed = (y) => toggled[y] ?? (!mes && y !== todayKey().slice(0,4) && y !== 'Sin fecha')
  const [generatingId, setGeneratingId] = useState(null)
  const [failed, setFailed] = useState(null) // { id, message }

  const handleOpen = async (r) => {
    if (generatingId) return
    setFailed(null)
    setGeneratingId(r.id)
    try {
      const items = (r.items||[]).map(item=>({
        ...item,
        checks: item.checks ? {
          pressure:item.checks.pressure===true, pasador:item.checks.pasador===true,
          seal:item.checks.seal===true, paint:item.checks.paint===true,
          handle:item.checks.handle===true, hose:item.checks.hose===true,
          nozzle:item.checks.nozzle===true, cylinder:item.checks.cylinder===true,
          signage:item.checks.signage===true,
        } : {}
      }))
      // jsPDF y las fuentes del PDF se descargan solo ahora, al generar el informe
      const { generateInspectionPDF } = await import('../utils/generatePDF')
      const pdf = generateInspectionPDF(r, items, r.omitidos||[], await reportBranding(r, org))
      const { file: fileName, title } = reportTitle(r)
      const blob = pdf.output('blob')
      const file = new File([blob], fileName, {type:'application/pdf'})
      if (navigator.canShare && navigator.canShare({files:[file]})) {
        await navigator.share({files:[file], title})
      } else { pdf.save(fileName) }
    } catch(err) { setFailed({ id: r.id, message: 'Error: '+errorText(err) }) } finally { setGeneratingId(null) }
  }

  const toggleYear = (y) => setToggled(p=>({...p,[y]:!isCollapsed(y)}))
  const monthLabel = (key) => { const [,m]=key.split('-'); return MONTHS[parseInt(m,10)-1]||key }

  // `date` ya es un día de calendario en hora de Colombia: su mes no se convierte.
  const siteReports = reports.filter(sel.matches)
  const months = [...new Set([mes, ...siteReports.map(r => r.date?.slice(0,7))].filter(Boolean))].sort().reverse()
  const visibleReports = mes ? siteReports.filter(r => r.date?.startsWith(mes)) : siteReports
  const monthName = (key) => `${monthLabel(key)} ${key.slice(0,4)}`
  const chooseMonth = (v) => setParams(v ? { mes: v } : {}, { replace: true, state: location.state })
  const byYear = visibleReports.reduce((acc,r)=>{
    const year=r.date?.slice(0,4)||'Sin fecha'
    const month=r.date?.slice(0,7)||'Sin fecha'
    if(!acc[year]) acc[year]={}
    if(!acc[year][month]) acc[year][month]=[]
    acc[year][month].push(r)
    return acc
  },{})

  const years = Object.keys(byYear).sort((a,b)=>b.localeCompare(a))

  const yearStats = (months) => {
    const all = Object.values(months).flat()
    return {
      n: all.length,
      ok: all.reduce((s,r)=>s+(r.totalOk||0),0),
      nov: all.reduce((s,r)=>s+(r.totalNovedad||0),0),
    }
  }

  return (
    <div className="min-h-dvh bg-page pb-nav">
      <TopBar title="Informes de inspección"/>
      {closed && (
        <p role="status" className="alert-ok mx-4 mt-3 px-3.5 py-2.5 flex items-center gap-2.5 text-[15px] font-medium">
          <DrawCheck size={20} strokeWidth={3} />Informe cerrado
        </p>
      )}
      {(sel.multiple || months.length > 0) && (
        <div className="px-4 pt-3 flex flex-col gap-2 lg:flex-row">
          {sel.multiple && (
            <div className="lg:w-72">
              <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} allowAll label=""/>
            </div>
          )}
          {months.length > 0 && (
            <SiteSelector label="" icon="history" aria-label="Mes" className="lg:w-72" value={mes} onChange={e => chooseMonth(e.target.value)}>
              <option value="">Todos los meses</option>
              {months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}
            </SiteSelector>
          )}
        </div>
      )}

      {loading ? (
        <Loading className="pt-3">
          <div className="list-card mx-4">
            {SIX.map(i => (
              <div key={i} className="flex items-stretch border-b border-line">
                <div className={`flex-1 min-w-0 flex flex-col gap-2 px-4 py-3 min-h-[88px] ${COLS} lg:min-h-14`}>
                  <Bone className="h-5 w-24" /><Bone className="h-4 w-24" /><Bone className="h-4 w-32 lg:w-full" />
                  <Bone className="h-1.5 w-full" /><Bone className="h-4 w-40 lg:w-full" />
                </div>
                <div className="w-14 shrink-0 flex items-center justify-center border-l border-line"><Bone className="size-6" /></div>
              </div>
            ))}
          </div>
        </Loading>
      ) : loadError ? (
        <ErrorNote className="mx-4 mt-4">{loadError}</ErrorNote>
      ) : reports.length===0 ? (
        <EmptyState className="pt-16" title="Sin informes aún" text="Los informes aparecen aquí al finalizar una inspección" />
      ) : mes && visibleReports.length===0 ? (
        <EmptyState className="pt-16" title={`Sin informes en ${monthName(mes)}`} text="Elige otro mes o Todos" />
      ) : (
        <div className="pt-3">
          {years.map(year => {
            const months = byYear[year]
            const collapsed = isCollapsed(year)
            const st = yearStats(months)
            const monthKeys = Object.keys(months).sort((a,b)=>b.localeCompare(a))
            const isCurrent = year===todayKey().slice(0,4)

            return (
              <section key={year}>
                {/* Encabezado del año */}
                <button onClick={()=>toggleYear(year)} aria-expanded={!collapsed}
                  className={`tap w-full min-h-16 px-4 flex items-center justify-between gap-3 border-y border-line text-left ${isCurrent ? 'bg-surface' : 'bg-page'}`}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon name="down" size={20} className={`transition-transform ${collapsed ? '-rotate-90' : ''}`} />
                    <span className="font-title text-[24px] leading-none num">{year}</span>
                    {isCurrent && <span className="text-[13px] text-ink-2 border border-border rounded-md px-1.5 py-0.5">Actual</span>}
                  </span>
                  <span className="flex flex-col items-end text-[14px] gap-0.5">
                    <span className="text-ink-2"><Num>{`${st.n} ${plural(st.n, 'inspección', 'inspecciones')} · ${monthKeys.length} ${plural(monthKeys.length, 'mes', 'meses')}`}</Num></span>
                    <span className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1"><PlatePicture status="ok" className="size-4" /><span className="num">{st.ok}</span></span>
                      {st.nov>0 && <span className="inline-flex items-center gap-1"><PlatePicture status="nov" className="size-4" /><span className="num">{st.nov}</span></span>}
                    </span>
                  </span>
                </button>

                {/* Meses */}
                {!collapsed && monthKeys.map(mk => (
                  <div key={mk}>
                    <p className="px-4 pt-4 pb-2 font-title text-[15px] text-ink-2">{monthLabel(mk)} <span className="num">{year}</span></p>
                    <div className="list-card mx-4">
                    <div aria-hidden="true" className={`hidden ${COLS} pl-4 pr-14 py-2 border-b border-line text-[13px] font-medium text-ink-2`}>
                      {['Fecha','Horario','Inspector','Cobertura','Resultado'].map(h => <span key={h}>{h}</span>)}
                    </div>
                    {[...months[mk]].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(r => {
                      const cov = r.totalRegistered>0 ? Math.round(((r.totalInspected||0)/r.totalRegistered)*100) : 100
                      const hasNov = (r.totalNovedad||0)>0
                      const hasOmit = (r.totalOmitidos||0)>0
                      return (
                        <Fragment key={r.id}>
                        <div className="flex items-stretch border-b border-line">
                          <button onClick={()=>handleOpen(r)} disabled={!!generatingId} className={`tap flex-1 min-w-0 text-left px-4 py-3 min-h-[88px] ${COLS} lg:min-h-14`}>
                            <span className="flex items-baseline gap-2 flex-wrap lg:contents">
                              <span className="num font-medium text-[17px]">{formatDate(r.date)}</span>
                              <span className="num text-[15px] text-ink-2">{r.startTime||'--'} → {r.endTime||'--'}</span>
                            </span>
                            <span className="block text-[15px] text-ink-2 truncate lg:whitespace-normal">{r.inspectorName}</span>
                            <span className="flex items-center gap-2 mt-1.5 lg:mt-0">
                              <span className="flex-1 h-1.5 rounded-xs bg-line overflow-hidden" aria-hidden="true">
                                <span className={`block h-full ${cov===100 ? 'bg-green' : 'bg-ink'}`} style={{width:`${cov}%`}} />
                              </span>
                              <span className="num text-[14px]">{cov}%</span>
                            </span>
                            <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5 mt-1.5 lg:mt-0 text-[15px]">
                              <span><span className="num font-medium">{r.totalInspected}</span> {plural(r.totalInspected, 'revisado', 'revisados')}</span>
                              <span className="inline-flex items-center gap-1"><PlatePicture status="ok" className="size-4" /><span className="num">{r.totalOk}</span></span>
                              {hasNov && <span className="inline-flex items-center gap-1"><PlatePicture status="nov" className="size-4" /><span className="num">{r.totalNovedad}</span></span>}
                              {hasOmit && <span className="text-ink-2"><span className="num font-medium">{r.totalOmitidos}</span> {plural(r.totalOmitidos, 'omitido', 'omitidos')}</span>}
                            </span>
                          </button>
                          <button onClick={()=>handleOpen(r)} disabled={!!generatingId} aria-label={`Descargar PDF del ${formatDate(r.date)}`}
                            className={`tap ${generatingId===r.id ? 'w-24' : 'w-14'} shrink-0 flex flex-col items-center justify-center gap-0.5 border-l border-line text-ink disabled:text-ink-2`}>
                            {generatingId===r.id
                              ? <span role="status" className="px-1 text-center text-[13px] font-medium leading-tight">Generando PDF…</span>
                              : <Icon name="download" />}
                          </button>
                        </div>
                        {failed?.id===r.id && <ErrorNote className="mx-4 my-2">{failed.message}</ErrorNote>}
                        </Fragment>
                      )
                    })}
                    </div>
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
