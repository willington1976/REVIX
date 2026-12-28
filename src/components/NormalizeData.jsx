import { useEffect, useState } from 'react'
import LoadingNote from './LoadingNote'
import { ActionButton, ConfirmSheet, ErrorNote } from './ui'
import { normalizeOrgData } from '../lib/userAdmin'
import { errorText } from '../lib/errorText'
import { plural } from '../utils/plural'
import { toast } from '../lib/toast'

const COLLECTIONS = { users: 'Usuario', organizations: 'Organización', sites: 'Sede', extinguishers: 'Extintor' }
const FIELDS = { name: 'nombre', address: 'dirección', zones: 'zonas', zone: 'zona', stationLeader: 'Líder de Estación', icaoCode: 'código OACI', nit: 'NIT', serial: 'serial', placa: 'placa', exactLocation: 'ubicación exacta' }

function Rows({ rows }) {
  const byOrg = Object.entries(rows.reduce((acc, r) => ({ ...acc, [r.orgName]: [...(acc[r.orgName] || []), r] }), {}))
  return byOrg.map(([orgName, list]) => (
    <section key={orgName}>
      <h3 className="font-title text-[16px] leading-tight pb-2 border-b border-border">{orgName}</h3>
      {list.map((r, i) => (
        <div key={i} className="border-b border-line py-2.5">
          <p className="text-[14px] text-ink-2 break-words">{COLLECTIONS[r.collection]} {r.label} · {FIELDS[r.field]}</p>
          <p className="break-words whitespace-pre-wrap">“{r.from}” → <b className="font-medium">“{r.to}”</b></p>
          {r.reason && <p className="text-[14px] text-red">{r.reason}. No se aplica: corrígelo a mano.</p>}
        </div>
      ))}
    </section>
  ))
}

// Solo superadmin (dentro de Organizaciones): primero simula; aplicar exige escribir NORMALIZAR.
export default function NormalizeData({ onApplied }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  const simulate = () => {
    setResult(null); setError('')
    normalizeOrgData({ apply: false }).then(setResult).catch(err => setError('No se pudo revisar: ' + errorText(err)))
  }
  useEffect(simulate, [])

  const apply = async () => {
    const done = await normalizeOrgData({ apply: true }) // si falla, ConfirmSheet muestra el error
    setConfirm(false)
    toast(`${done.changes.length} ${plural(done.changes.length, 'dato normalizado', 'datos normalizados')}`)
    onApplied?.()
    simulate()
  }

  if (error) return <><ErrorNote>{error}</ErrorNote><ActionButton variant="secondary" icon="refresh" onClick={simulate}>Reintentar</ActionButton></>
  if (!result) return <LoadingNote className="text-ink-2" label="Revisando los datos..." />
  const { changes, conflicts } = result
  const n = changes.length
  return (
    <>
      <p>Simulación: todavía no se ha escrito nada. Los informes emitidos y las plantillas no se tocan.</p>
      {conflicts.length > 0 && (
        <>
          <h2 className="font-title text-[18px] leading-tight text-red">{conflicts.length} {plural(conflicts.length, 'conflicto', 'conflictos')}</h2>
          <Rows rows={conflicts} />
        </>
      )}
      <h2 className="font-title text-[18px] leading-tight">{n ? `${n} ${plural(n, 'cambio propuesto', 'cambios propuestos')}` : 'No hay nada que cambiar'}</h2>
      <Rows rows={changes} />
      {n > 0 && <ActionButton variant="primary" size="lg" onClick={() => setConfirm(true)}>Aplicar cambios</ActionButton>}
      {confirm && (
        <ConfirmSheet title={`¿Normalizar ${n} ${plural(n, 'dato', 'datos')}?`} confirmLabel="Normalizar" requireText="NORMALIZAR"
          onConfirm={apply} onCancel={() => setConfirm(false)}>
          <p>Se reescriben en la base de datos y no se puede deshacer desde la app.</p>
        </ConfirmSheet>
      )}
    </>
  )
}
