import { useEffect, useState } from 'react'
import LoadingNote from './LoadingNote'
import { ActionButton, ConfirmSheet, ErrorNote } from './ui'
import { migrateCatalog } from '../lib/userAdmin'
import { errorText } from '../lib/errorText'
import { plural } from '../utils/plural'
import { toast } from '../lib/toast'

const FIELDS = { type: 'tipo', capacityUnit: 'unidad', hydroIntervalYears: 'intervalo hidrostático', homolograma: 'homologación' }

// Conteo por conversión: "tipo: “PQS” → “pqs_abc” · 12".
function Summary({ rows }) {
  const counts = rows.reduce((acc, r) => {
    const k = `${FIELDS[r.field]}: “${r.from}”${r.to === undefined ? '' : ` → “${r.to}”`}`
    return { ...acc, [k]: (acc[k] || 0) + 1 }
  }, {})
  return (
    <ul>
      {Object.entries(counts).map(([k, n]) => (
        <li key={k} className="flex justify-between gap-4 border-b border-line py-2"><span className="min-w-0 break-words">{k}</span><b className="num font-medium">{n}</b></li>
      ))}
    </ul>
  )
}

function Rows({ rows }) {
  return (
    <ul>
      {rows.map((r, i) => (
        <li key={i} className="border-b border-line py-2 text-[14px] break-words">
          <span className="text-ink-2">{r.orgName} · {r.label} · {FIELDS[r.field]}: </span>
          “{r.from}”{r.to !== undefined && <> → <b className="font-medium">“{r.to}”</b></>}
        </li>
      ))}
    </ul>
  )
}

function Block({ title, rows }) {
  return (
    <>
      <h2 className="font-title text-[18px] leading-tight">{title}</h2>
      <Summary rows={rows} />
      <details>
        <summary className="min-h-12 flex items-center font-medium cursor-pointer">Ver la lista</summary>
        <Rows rows={rows} />
      </details>
    </>
  )
}

// Solo superadmin (dentro de Organizaciones): primero simula; aplicar exige escribir ACTUALIZAR.
export default function UpdateCatalog() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  const simulate = () => {
    setResult(null); setError('')
    migrateCatalog({ apply: false }).then(setResult).catch(err => setError('No se pudo revisar: ' + errorText(err)))
  }
  useEffect(simulate, [])

  const apply = async () => {
    const done = await migrateCatalog({ apply: true }) // si falla, ConfirmSheet muestra el error
    setConfirm(false)
    toast(`${done.changes.length} ${plural(done.changes.length, 'dato actualizado', 'datos actualizados')}`)
    simulate()
  }

  if (error) return <><ErrorNote>{error}</ErrorNote><ActionButton variant="secondary" icon="refresh" onClick={simulate}>Reintentar</ActionButton></>
  if (!result) return <LoadingNote className="text-ink-2" label="Revisando los extintores..." />
  const { changes, unknown } = result
  const n = changes.length
  return (
    <>
      <p>Simulación: todavía no se ha escrito nada. Los informes emitidos, las plantillas, los borradores y los usuarios no se tocan.</p>
      {unknown.length > 0 && <Block title={`${unknown.length} sin conversión (no se cambian)`} rows={unknown} />}
      {n > 0
        ? <Block title={`${n} ${plural(n, 'cambio propuesto', 'cambios propuestos')}`} rows={changes} />
        : <h2 className="font-title text-[18px] leading-tight">No hay nada que cambiar</h2>}
      {n > 0 && <ActionButton variant="primary" size="lg" onClick={() => setConfirm(true)}>Aplicar cambios</ActionButton>}
      {confirm && (
        <ConfirmSheet title={`¿Actualizar ${n} ${plural(n, 'dato', 'datos')}?`} confirmLabel="Actualizar" requireText="ACTUALIZAR"
          onConfirm={apply} onCancel={() => setConfirm(false)}>
          <p>Se reescriben en la base de datos y no se puede deshacer desde la app.</p>
        </ConfirmSheet>
      )}
    </>
  )
}
