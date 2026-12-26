import { useState, useEffect, Fragment } from 'react'
import LoadingNote from '../components/LoadingNote'
import { getDocs, query, orderBy } from 'firebase/firestore'
import { reportsCol } from '../lib/paths'
import { reportTitle } from '../utils/reportMeta'
import { useSiteSelection } from '../hooks/useSiteSelection'
import SiteSelect from '../components/SiteSelect'
import { useAuth } from '../contexts/AuthContext'
import { loadOrgBranding } from '../utils/branding'
import { TopBar } from '../components/AppShell'
import { BottomNav, EmptyState, ErrorNote, Icon, Num, PlatePicture } from '../components/ui'
import { formatDate } from '../utils/formatDate'
import { plural } from '../utils/plural'
import { errorText } from '../lib/errorText'

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export default function Reports() {
  const { orgId, org } = useAuth()
  const sel = useSiteSelection()
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [collapsedYears, setCollapsedYears] = useState({})
  const [generatingId, setGeneratingId] = useState(null)
  const [failed, setFailed] = useState(null) // { id, message }

  useEffect(() => {
    getDocs(query(reportsCol(orgId),orderBy('createdAt','desc')))
      .then(snap => {
        const data = snap.docs.map(d=>({id:d.id,...d.data()}))
          .sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))
        setReports(data)
        const currentYear = new Date().getFullYear().toString()
        const years = [...new Set(data.map(r=>r.date?.slice(0,4)).filter(Boolean))]
        const init = {}
        years.forEach(y=>{ if(y!==currentYear) init[y]=true })
        setCollapsedYears(init)
        setLoading(false)
      })
  }, [orgId])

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
      const pdf = generateInspectionPDF(r, items, r.omitidos||[], await loadOrgBranding(org))
      const { file: fileName, title } = reportTitle(r)
      const blob = pdf.output('blob')
      const file = new File([blob], fileName, {type:'application/pdf'})
      if (navigator.canShare && navigator.canShare({files:[file]})) {
        await navigator.share({files:[file], title})
      } else { pdf.save(fileName) }
    } catch(err) { setFailed({ id: r.id, message: 'Error: '+errorText(err) }) } finally { setGeneratingId(null) }
  }

  const toggleYear = (y) => setCollapsedYears(p=>({...p,[y]:!p[y]}))
  const monthLabel = (key) => { const [,m]=key.split('-'); return MONTHS[parseInt(m,10)-1]||key }

  const visibleReports = reports.filter(sel.matches)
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
    <div className="min-h-dvh bg-paper pb-nav">
      <TopBar title="Informes de inspección"/>
      {sel.multiple && (
        <div className="px-4 pt-3">
          <SiteSelect sites={sel.sites} value={sel.siteId} onChange={sel.setSiteId} allowAll label=""/>
        </div>
      )}

      {loading ? (
        <LoadingNote className="px-4 py-6 text-[16px] text-ink-2" label="Cargando informes..." />
      ) : reports.length===0 ? (
        <EmptyState className="pt-16" title="Sin informes aún" text="Los informes aparecen aquí al finalizar una inspección" />
      ) : (
        <div className="pt-3">
          {years.map(year => {
            const months = byYear[year]
            const collapsed = collapsedYears[year]
            const st = yearStats(months)
            const monthKeys = Object.keys(months).sort((a,b)=>b.localeCompare(a))
            const isCurrent = year===new Date().getFullYear().toString()

            return (
              <section key={year}>
                {/* Encabezado del año */}
                <button onClick={()=>toggleYear(year)} aria-expanded={!collapsed}
                  className={`w-full min-h-16 px-4 flex items-center justify-between gap-3 border-y-2 border-ink text-left ${isCurrent ? 'bg-card' : 'bg-paper'}`}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon name="down" className={`transition-transform ${collapsed ? '-rotate-90' : ''}`} />
                    <span className="font-cond-x font-black text-[34px] leading-none tabular-nums">{year}</span>
                    {isCurrent && <span className="font-cond font-bold uppercase text-[13px] tracking-wide border-2 border-ink px-1.5 py-0.5">Actual</span>}
                  </span>
                  <span className="flex flex-col items-end text-[14px] gap-0.5">
                    <span className="text-ink-2"><Num>{`${st.n} ${plural(st.n, 'inspección', 'inspecciones')} · ${monthKeys.length} ${plural(monthKeys.length, 'mes', 'meses')}`}</Num></span>
                    <span className="flex items-center gap-3 font-bold">
                      <span className="inline-flex items-center gap-1"><PlatePicture status="ok" className="size-4" /><span className="num">{st.ok}</span></span>
                      {st.nov>0 && <span className="inline-flex items-center gap-1"><PlatePicture status="nov" className="size-4" /><span className="num">{st.nov}</span></span>}
                    </span>
                  </span>
                </button>

                {/* Meses */}
                {!collapsed && monthKeys.map(mk => (
                  <div key={mk}>
                    <p className="px-4 pt-3 pb-1 bg-paper border-b border-ink font-cond font-bold text-[17px]">{monthLabel(mk)} <span className="num">{year}</span></p>
                    {[...months[mk]].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(r => {
                      const cov = r.totalRegistered>0 ? Math.round(((r.totalInspected||0)/r.totalRegistered)*100) : 100
                      const hasNov = (r.totalNovedad||0)>0
                      const hasOmit = (r.totalOmitidos||0)>0
                      return (
                        <Fragment key={r.id}>
                        <div className="flex items-stretch bg-card border-b border-rule">
                          <button onClick={()=>handleOpen(r)} disabled={!!generatingId} className="flex-1 min-w-0 text-left px-4 py-3 min-h-[88px]">
                            <span className="flex items-baseline gap-2 flex-wrap">
                              <span className="num font-bold text-[20px]">{formatDate(r.date)}</span>
                              <span className="num text-[15px] text-ink-2">{r.startTime||'--'} → {r.endTime||'--'}</span>
                            </span>
                            <span className="block text-[15px] text-ink-2 truncate">{r.inspectorName}</span>
                            <span className="flex items-center gap-2 mt-1.5">
                              <span className="flex-1 h-2.5 border border-ink bg-paper" aria-hidden="true">
                                <span className={`block h-full ${cov===100 ? 'bg-green' : 'bg-ink'}`} style={{width:`${cov}%`}} />
                              </span>
                              <span className="num text-[14px] font-semibold">{cov}%</span>
                            </span>
                            <span className="flex flex-wrap items-center gap-x-4 gap-y-0.5 mt-1.5 text-[15px]">
                              <span><span className="num font-bold">{r.totalInspected}</span> {plural(r.totalInspected, 'revisado', 'revisados')}</span>
                              <span className="inline-flex items-center gap-1 font-bold"><PlatePicture status="ok" className="size-4" /><span className="num">{r.totalOk}</span></span>
                              {hasNov && <span className="inline-flex items-center gap-1 font-bold"><PlatePicture status="nov" className="size-4" /><span className="num">{r.totalNovedad}</span></span>}
                              {hasOmit && <span className="text-ink-2"><span className="num font-bold">{r.totalOmitidos}</span> {plural(r.totalOmitidos, 'omitido', 'omitidos')}</span>}
                            </span>
                          </button>
                          <button onClick={()=>handleOpen(r)} disabled={!!generatingId} aria-label={`Descargar PDF del ${formatDate(r.date)}`}
                            className={`${generatingId===r.id ? 'w-24' : 'w-14'} shrink-0 flex flex-col items-center justify-center gap-0.5 border-l border-rule text-ink disabled:text-ink-2`}>
                            {generatingId===r.id
                              ? <span role="status" className="px-1 text-center text-[13px] font-bold leading-tight">Generando PDF…</span>
                              : <Icon name="download" />}
                          </button>
                        </div>
                        {failed?.id===r.id && <ErrorNote className="mx-4 my-2">{failed.message}</ErrorNote>}
                        </Fragment>
                      )
                    })}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      )}
      <BottomNav />
    </div>
  )
}
