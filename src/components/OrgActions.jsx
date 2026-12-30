import { useEffect, useState } from 'react'
import LoadingNote from './LoadingNote'
import { ActionButton, ConfirmSheet, ErrorNote, Sheet } from './ui'
import { deleteOrganization, setOrganizationActive } from '../lib/userAdmin'
import { errorText } from '../lib/errorText'
import { plural } from '../utils/plural'
import { toast } from '../lib/toast'

// Solo superadmin (dentro de Organizaciones).
export function OrgActiveSheet({ org, onClose, onDone }) {
  const off = org.active !== false
  const run = async () => {
    await setOrganizationActive({ orgId: org.id, active: !off }) // si falla, ConfirmSheet muestra el error
    toast(off ? 'Organización desactivada' : 'Organización reactivada')
    onClose(); onDone()
  }
  return (
    <ConfirmSheet title={`¿${off ? 'Desactivar' : 'Reactivar'} ${org.name}?`} confirmLabel={off ? 'Desactivar' : 'Reactivar'}
      variant={off ? 'danger' : 'primary'} onConfirm={run} onCancel={onClose}>
      <p>{off
        ? 'Sus usuarios no podrán ingresar hasta que la reactives. No se borra nada.'
        : 'Vuelven a ingresar los usuarios que se deshabilitaron al desactivarla. Los desactivados uno a uno siguen así.'}</p>
    </ConfirmSheet>
  )
}

const COUNTS = [
  ['sites', 'Sedes'], ['extinguishers', 'Extintores activos'], ['deleted', 'Eliminados (recuperables)'],
  ['purged', 'Eliminados definitivamente'], ['reports', 'Informes'], ['users', 'Usuarios'],
  ['imports', 'Importaciones'], ['drafts', 'Borradores'], ['files', 'Archivos'],
]

const Counts = ({ counts }) => (
  <dl>
    {COUNTS.map(([key, label]) => (
      <div key={key} className="flex justify-between gap-4 py-1 border-b border-line">
        <dt className="text-ink-2">{label}</dt><dd className="num font-medium">{counts[key]}</dd>
      </div>
    ))}
  </dl>
)

export function DeleteOrgSheet({ org, onClose, onDone, onDeactivate }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    deleteOrganization({ orgId: org.id, mode: 'summary' }).then(setSummary)
      .catch(err => setError('No se pudo revisar: ' + errorText(err)))
  }, [org.id])

  const remove = async () => {
    setRunning(true)
    try {
      await deleteOrganization({ orgId: org.id, mode: 'confirm', confirmName: summary.name })
      setDone(true)
    } finally { setRunning(false); onDone() } // si falla, la lista muestra "Eliminación pendiente"
  }

  const title = `Eliminar ${org.name}`
  const close = <ActionButton variant="secondary" onClick={onClose}>Cerrar</ActionButton>
  const step = (heading, children) => <Sheet title={heading}><div className="px-4 pb-1 flex flex-col gap-3">{children}</div></Sheet>

  if (done) return step('Organización eliminada', <><p role="status">{org.name} y todos sus datos se borraron.</p>{close}</>)
  if (error) return step(title, <><ErrorNote>{error}</ErrorNote>{close}</>)
  if (!summary) return step(title, <><LoadingNote className="text-ink-2" label="Contando los datos..." />{close}</>)

  const { reports } = summary.counts
  if (reports > 0) return step(title, <>
    <Counts counts={summary.counts} />
    <p role="alert" className="alert-warn px-3.5 py-2.5 font-medium">
      Esta organización tiene {reports} {plural(reports, 'informe emitido', 'informes emitidos')}. Desactívala en lugar de eliminarla
    </p>
    {org.active !== false
      ? <ActionButton variant="primary" onClick={onDeactivate}>Desactivar en su lugar</ActionButton>
      : <p className="text-ink-2">Ya está desactivada.</p>}
    {close}
  </>)

  return (
    <ConfirmSheet title={title} confirmLabel="Eliminar definitivamente" requireText={summary.name}
      requireLabel="Escribe el nombre exacto de la organización" onConfirm={remove} onCancel={onClose}>
      <Counts counts={summary.counts} />
      <p>Se borran sus usuarios, datos y archivos. No se puede deshacer.</p>
      {running && <LoadingNote className="text-ink-2" label="Eliminando... No cierres la app." />}
    </ConfirmSheet>
  )
}
