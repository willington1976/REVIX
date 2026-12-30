// "Eliminados definitivamente" (solo admin): el archivo de purgedExtinguishers, solo lectura.
import { useEffect, useState } from 'react'
import { collection, getDocs, query, orderBy } from 'firebase/firestore'
import { extinguisherDoc, purgedCol } from '../lib/paths'
import { useLive } from '../lib/liveQuery'
import { changeLines, changeTitle } from '../lib/changeText'
import { errorText } from '../lib/errorText'
import { useAuth } from '../contexts/AuthContext'
import { agentLabel, capacityLabel, homologationLabel } from '../utils/catalog'
import { formatDate, timeLabel } from '../utils/dates'
import { ErrorNote, Num, Sheet } from './ui'
import { Bone, Loading } from './Skeletons'

const when = (at) => { const d = at?.toDate?.(); return d ? `${formatDate(d)} ${timeLabel(d)}` : '' }
const place = (e) => [e.zone, e.exactLocation].filter(Boolean).join(' · ')

function PurgedSheet({ orgId, ext, onClose }) {
  const { sites = [] } = useAuth()
  const [changes, setChanges] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getDocs(query(collection(extinguisherDoc(orgId, ext.id), 'changes'), orderBy('at', 'desc')))
      .then(snap => setChanges(snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))))
      .catch(err => { setError('No se pudo cargar el historial: ' + errorText(err)); setChanges([]) })
  }, [orgId, ext.id])

  const rows = [
    ['Sede', sites.find(s => s.id === ext.siteId)?.name],
    ['Zona', ext.zone], ['Ubicación', ext.exactLocation], ['Serial', ext.serial], ['# Placa inventario', ext.placa],
    ['Tipo', agentLabel(ext.type)], ['Capacidad', capacityLabel(ext)],
    ['Próxima recarga (vence)', formatDate(ext.expiryDate)], ['Última recarga', formatDate(ext.lastRecharge)],
    ['Último test hidrostático', formatDate(ext.lastHydroTest)], ['Homologación', homologationLabel(ext.homolograma)],
    ['Registrado por', ext.createdBy], ['Eliminado por', ext.purgedByName], ['Eliminado el', when(ext.purgedAt)],
    ['Motivo', ext.reason],
  ].filter(([, v]) => v)

  return (
    <Sheet title={`Extintor ${ext.serial}`} onClose={onClose}>
      <dl className="px-4">
        {rows.map(([l, v]) => (
          <div key={l} className="flex justify-between gap-4 py-2 border-b border-line">
            <dt className="text-[15px] text-ink-2 shrink-0">{l}</dt>
            <dd className="font-medium text-right min-w-0 break-words"><Num>{String(v)}</Num></dd>
          </div>
        ))}
      </dl>
      {[ext.photoContext, ext.photoClose].filter(Boolean).map(url => <img key={url} src={url} alt="Foto archivada" className="mx-4 mt-3 w-[calc(100%-2rem)] rounded-xl border border-line" />)}
      <h4 className="px-4 pt-4 pb-1 font-title text-[17px]">Historial de cambios</h4>
      <ErrorNote className="mx-4">{error}</ErrorNote>
      {!changes ? <Loading className="px-4"><Bone className="h-5 w-40" /><Bone className="h-4 w-56 mt-2" /></Loading>
        : changes.length === 0 && !error ? <p className="px-4 text-ink-2">Sin cambios registrados</p>
        : changes.map(c => (
          <div key={c.id} className="px-4 py-2 border-b border-line">
            <p className="font-medium">{changeTitle(c)}</p>
            {changeLines(c, sites).map(line => <p key={line} className="text-[15px] break-words"><Num>{line}</Num></p>)}
            {c.reason && <p className="text-[15px] break-words">Motivo: {c.reason}</p>}
            <p className="text-[14px] text-ink-2"><Num>{`${c.byName} · ${when(c.at)}`}</Num></p>
          </div>
        ))}
    </Sheet>
  )
}

export default function PurgedList({ orgId }) {
  const live = useLive(`purged:${orgId}`, () => purgedCol(orgId), { keep: false })
  const [open, setOpen] = useState(null)
  const list = [...live.docs].sort((a, b) => (b.purgedAt?.seconds || 0) - (a.purgedAt?.seconds || 0))

  return (
    <section className="px-4 pt-5" aria-label="Eliminados definitivamente">
      <h2 className="font-title text-[18px] pb-2">Eliminados definitivamente</h2>
      {live.loading ? <Loading><Bone className="h-16 rounded-xl" /></Loading>
        : live.error ? <ErrorNote>{'No se pudo cargar el archivo: ' + errorText(live.error)}</ErrorNote>
        : live.missing ? <p className="text-ink-2">Sin conexión: el archivo todavía no se ha descargado en este dispositivo</p>
        : list.length === 0 ? <p className="text-ink-2">No hay extintores eliminados definitivamente.</p>
        : (
          <div className="list-card">
            {list.map(e => (
              <button key={e.id} onClick={() => setOpen(e)} className="w-full min-h-[72px] px-4 py-3 border-b border-line text-left">
                <span className="block font-cond text-[20px] leading-tight">{e.serial}</span>
                <span className="block text-[15px]">{agentLabel(e.type)} · {place(e)}</span>
                <span className="block text-[14px] text-ink-2"><Num>{`${e.purgedByName} · ${when(e.purgedAt)}`}</Num></span>
              </button>
            ))}
          </div>
        )}
      {open && <PurgedSheet orgId={orgId} ext={open} onClose={() => setOpen(null)} />}
    </section>
  )
}
