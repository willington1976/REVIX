import { useState } from 'react'
import { Link } from 'react-router-dom'
import { limit, orderBy, query } from 'firebase/firestore'
import { reportsCol } from '../lib/paths'
import { useLive } from '../lib/liveQuery'
import { openReport } from '../lib/openReport'
import { errorText } from '../lib/errorText'
import { nextExpiring } from '../utils/nextExpiring'
import { agentLabel } from '../utils/catalog'
import { formatDate } from '../utils/dates'
import { Bone, Loading } from './Skeletons'
import { ErrorNote, Icon } from './ui'

// Fila 2 de Hoy, solo en escritorio.
const DATE_COLOR = { vencido: 'text-red-num', critico: 'text-yellow-num', advertencia: 'text-yellow-num' }
const NEXT_COLS = 'grid grid-cols-[6rem_minmax(0,1fr)_5rem_6rem] gap-3 px-4 items-center'
const REPORT_COLS = 'grid grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.3fr)] gap-3 items-center'

function Card({ title, to, children }) {
  return (
    <section aria-label={title} className="list-card self-start">
      <div className="flex items-center justify-between gap-3 px-4 border-b border-line">
        <h2 className="font-medium">{title}</h2>
        <Link to={to} className="inline-flex items-center min-h-11 text-[14px] underline underline-offset-4">Ver todos</Link>
      </div>
      {children}
    </section>
  )
}

export default function HoyDesktop({ orgId, org, sites, extinguishers }) {
  const live = useLive(`last-reports:${orgId}`, () => query(reportsCol(orgId), orderBy('createdAt', 'desc'), limit(3)))
  const next = nextExpiring(extinguishers)
  const [busy, setBusy] = useState(null)
  const [failed, setFailed] = useState('')
  const siteName = (r) => sites.find(s => s.id === r.siteId)?.name || r.printed?.siteName || ''

  const download = async (r) => {
    setBusy(r.id); setFailed('')
    try { await openReport(r, org) } catch (err) { setFailed('Error: ' + errorText(err)) } finally { setBusy(null) }
  }

  const head = 'py-2 border-b border-line text-[13px] font-medium text-ink-2'
  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Card title="Siguientes en vencer" to="/extinguishers">
        {next.length === 0 ? <p className="px-4 py-4 text-ink-2">Sin fechas de vencimiento registradas</p> : (<>
          <div aria-hidden="true" className={`${NEXT_COLS} ${head}`}>
            <span>Serial</span><span>Ubicación · tipo</span><span>Vence</span><span className="text-right">Fecha</span>
          </div>
          {next.map(({ ext, check }) => (
            <Link key={ext.id} to={`/extinguishers/${ext.id}`} className={`${NEXT_COLS} min-h-[52px] py-1 border-b border-line`}>
              <span className="font-cond text-[18px] leading-tight break-words">{ext.serial || ext.placa}</span>
              <span className="line-clamp-2 leading-tight text-[14px]">{[ext.exactLocation || ext.zone, agentLabel(ext.type)].filter(Boolean).join(' · ')}</span>
              <span className="text-[14px] text-ink-2">{check.short}</span>
              <span className={`num text-right ${DATE_COLOR[check.level] || 'text-ink-2'}`}>{formatDate(check.date)}</span>
            </Link>
          ))}
        </>)}
      </Card>

      <Card title="Últimos informes" to="/reports">
        {live.loading ? (
          <Loading><div className="px-4 py-3 flex flex-col gap-4"><Bone className="h-5" /><Bone className="h-5" /><Bone className="h-5" /></div></Loading>
        ) : live.error || live.missing ? (
          <p className="px-4 py-4 text-ink-2">Los informes no están disponibles en este momento</p>
        ) : live.docs.length === 0 ? (
          <p className="px-4 py-4 text-ink-2">Aún no hay informes este mes</p>
        ) : live.docs.map(r => (
          <div key={r.id} className="flex items-center gap-3 pl-4 pr-1 min-h-[52px] py-1 border-b border-line">
            <div className={`flex-1 min-w-0 ${REPORT_COLS}`}>
              <span className="num font-medium">{formatDate(r.date)}</span>
              <span className="truncate text-[14px] text-ink-2">{siteName(r)}</span>
              <span className="text-[14px] break-words">{[r.inspectorName, r.printed?.signers?.second].filter(Boolean).join(', ')}</span>
            </div>
            <button type="button" onClick={() => download(r)} disabled={!!busy} aria-label={`Descargar PDF del ${formatDate(r.date)}`}
              className="size-11 shrink-0 flex items-center justify-center rounded-md pressable disabled:text-ink-2">
              {busy === r.id ? <span role="status" className="text-[13px]">…</span> : <Icon name="download" size={20} />}
            </button>
          </div>
        ))}
        {failed && <ErrorNote className="mx-4 my-2">{failed}</ErrorNote>}
      </Card>
    </div>
  )
}
