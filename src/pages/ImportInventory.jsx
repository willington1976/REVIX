import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { TopBar, AppFooter } from '../components/AppShell'
import { ActionButton, ConfirmSheet, ErrorNote, Section } from '../components/ui'
import { errorText } from '../lib/errorText'
import { toast } from '../lib/toast'
import { buildTemplate, readInventory, headerOf, MAX_ROWS } from '../lib/inventoryExcel'
import { importExtinguishers, undoImport, recentImports } from '../lib/inventoryImport'
import { formatDate } from '../utils/dates'
import { plural } from '../utils/plural'

const UNDO_MS = 72 * 3_600_000
const STATUS = { done: '', running: 'En curso', failed: 'Incompleta', undone: 'Deshecha' }
const extintores = (n) => `${n} ${plural(n, 'extintor', 'extintores')}`

function Issues({ title, list }) {
  if (!list.length) return null
  return (
    <div>
      <p className="font-medium text-[15px] mb-1.5">{title}</p>
      <ul className="list-card max-h-72 overflow-y-auto">
        {list.map((e, i) => (
          <li key={i} className="px-4 py-2 border-b border-line text-[14px] lg:grid lg:grid-cols-[5rem_14rem_1fr] lg:gap-3">
            <span className="num font-medium">Fila {e.row}</span>
            <span className="lg:hidden"> · </span><span>{headerOf(e.field)}{e.value ? ` ${e.value}` : ''}</span>
            <span className="block text-ink-2">{e.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ImportInventory() {
  const { profile, orgId, orgName, sites, refreshOrg } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [outdated, setOutdated] = useState(false)
  const [preview, setPreview] = useState(null) // { importId, fileName, rows, formulas, result }
  const [done, setDone] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const [history, setHistory] = useState([])
  const [historyError, setHistoryError] = useState('')
  const [undoing, setUndoing] = useState(null)

  const loadHistory = useCallback(() => recentImports(orgId)
    .then(list => {
      const limit = Date.now() - UNDO_MS // el servidor vuelve a comprobarlo
      setHistory(list.map(h => ({ ...h, at: h.createdAt?.toDate?.(), undoable: h.status !== 'undone' && h.createdAt?.toMillis?.() > limit })))
      setHistoryError('')
    })
    .catch(err => setHistoryError('No se pudo cargar el historial: ' + errorText(err))), [orgId])
  useEffect(() => { loadHistory() }, [loadHistory])

  const download = async () => {
    setError(''); setBusy('template')
    try {
      const url = URL.createObjectURL(new Blob([await buildTemplate(sites)]))
      const a = Object.assign(document.createElement('a'), { href: url, download: 'REVIX_inventario.xlsx' })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) { setError('No se pudo generar la plantilla: ' + errorText(err)) }
    finally { setBusy('') }
  }

  const upload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = '' // permite volver a elegir el mismo archivo corregido
    if (!file) return
    setError(''); setOutdated(false); setPreview(null); setDone(null); setBusy('file')
    try {
      const { rows, formulas } = await readInventory(file)
      if (!rows.length) throw new Error('El archivo no tiene filas para importar')
      const result = await importExtinguishers({ orgId, rows, mode: 'dryRun' })
      setPreview({ importId: crypto.randomUUID(), fileName: file.name, rows, formulas, result })
    } catch (err) { setOutdated(!!err.outdated); setError(errorText(err)) }
    finally { setBusy('') }
  }

  const run = async () => {
    const { rows, importId, fileName } = preview
    try {
      const result = await importExtinguishers({ orgId, rows, importId, fileName, mode: 'confirm' })
      setDone(result); setPreview(null); setConfirm(false)
      refreshOrg() // zonas nuevas
    } finally { loadHistory() }
  }

  const undo = async () => {
    const { removed } = await undoImport({ orgId, importId: undoing.id })
    setUndoing(null); setDone(null)
    toast(`Importación deshecha: ${extintores(removed)} ${plural(removed, 'eliminado', 'eliminados')}`)
    refreshOrg(); loadHistory()
  }

  const result = preview?.result
  const duplicates = result?.errors.filter(e => e.duplicate) ?? []
  const others = result?.errors.filter(e => !e.duplicate) ?? []

  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Importar inventario" back />
      <div className="px-4 py-5 flex flex-col gap-6 lg:max-w-[800px] lg:mx-auto">

        <Section title="1. Plantilla y archivo">
          <p className="text-[15px] text-ink-2 lg:col-span-2">
            Descarga la plantilla de {orgName || 'tu organización'}, llénala y súbela. Solo crea extintores nuevos: no cambia los registrados.
            Archivo .xlsx de máximo 2 MB y {MAX_ROWS} filas.
          </p>
          <ActionButton variant="secondary" icon="download" onClick={download} disabled={!!busy}>
            {busy === 'template' ? 'Generando…' : 'Descargar plantilla'}
          </ActionButton>
          <label className="block">
            <span className="sr-only">Subir archivo .xlsx</span>
            <input type="file" accept=".xlsx" onChange={upload} disabled={!!busy}
              className="w-full min-h-12 text-[15px] file:min-h-12 file:mr-3 file:px-4 file:rounded-md file:border file:border-border file:bg-surface file:text-ink file:font-medium" />
          </label>
          <div className="flex flex-col gap-2 lg:col-span-2 empty:hidden">
            {busy === 'file' && <p role="status" className="text-[15px] text-ink-2">Revisando el archivo…</p>}
            <ErrorNote>{error}</ErrorNote>
            {outdated && <ActionButton variant="text" onClick={download}>Descargar la plantilla actual</ActionButton>}
          </div>
        </Section>

        {preview && (
          <Section title="2. Vista previa">
            <div className="flex flex-col gap-3 lg:col-span-2">
              <p className="text-[16px]">
                <b>{result.ready}</b> {plural(result.ready, 'listo', 'listos')} para importar · <b>{result.withErrors}</b> con errores (no se importan)
              </p>
              {result.newZones.length > 0 && (
                <p className="alert-warn px-3.5 py-2.5 text-[15px]">
                  Zonas nuevas que se crearán: {result.newZones.map(z => sites.length > 1 ? `${z.zone} (${z.site})` : z.zone).join(', ')}
                </p>
              )}
              {preview.formulas.length > 0 && (
                <p className="alert-warn px-3.5 py-2.5 text-[15px]">
                  Se ignoraron las fórmulas: {preview.formulas.slice(0, 10).map(f => `fila ${f.row} (${f.column})`).join(', ')}
                  {preview.formulas.length > 10 && '…'}
                </p>
              )}
              <Issues title="Seriales y placas repetidos" list={duplicates} />
              <Issues title="Otros errores" list={others} />
              {result.warnings.length > 0 && (
                <div className="alert-warn px-3.5 py-2.5">
                  <Issues title="Revisa antes de importar (estas filas sí se importan)" list={result.warnings} />
                </div>
              )}
              <ActionButton variant="primary" size="lg" icon="check" disabled={!result.ready} onClick={() => setConfirm(true)}>
                3. Aprobar e importar
              </ActionButton>
            </div>
          </Section>
        )}

        {done && (
          <Section title="Importación terminada">
            <div className="flex flex-col gap-3 lg:col-span-2">
              <p className="alert-ok px-3.5 py-2.5 text-[15px] font-medium" role="status">
                {extintores(done.created)} {plural(done.created, 'creado', 'creados')} · {done.withErrors} {plural(done.withErrors, 'fila', 'filas')} con errores · {done.zonesCreated.length} {plural(done.zonesCreated.length, 'zona nueva', 'zonas nuevas')}
              </p>
              {profile?.role === 'admin'
                ? <ActionButton variant="primary" icon="download" onClick={() => navigate('/extinguishers')}>Etiquetas QR</ActionButton>
                : <p className="text-[15px] text-ink-2">Las etiquetas QR las imprime el admin de la organización desde Inventario.</p>}
            </div>
          </Section>
        )}

        <Section title="Últimas importaciones">
          <div className="flex flex-col gap-2 lg:col-span-2">
            <ErrorNote>{historyError}</ErrorNote>
            {!historyError && !history.length && <p className="text-[15px] text-ink-2">Todavía no hay importaciones.</p>}
            {history.length > 0 && (
              <ul className="list-card">
                {history.map(h => {
                  return (
                    <li key={h.id} className="flex items-center gap-3 px-4 py-3 border-b border-line">
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-medium break-words">{h.fileName || 'Archivo'}</p>
                        <p className="text-[14px] text-ink-2">
                          {formatDate(h.at)} · {h.userName} · {extintores(h.created)}{STATUS[h.status] ? ` · ${STATUS[h.status]}` : ''}
                        </p>
                      </div>
                      {h.undoable && (
                        <ActionButton variant="secondary" block={false} className="!text-red" onClick={() => setUndoing(h)}>Deshacer</ActionButton>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Section>
      </div>

      {confirm && (
        <ConfirmSheet title={`¿Importar ${extintores(result.ready)}?`} confirmLabel="Importar" variant="primary"
          onConfirm={run} onCancel={() => setConfirm(false)}>
          <p>Se crearán {extintores(result.ready)} en {orgName || 'la organización'}. Las filas con error no se importan.</p>
        </ConfirmSheet>
      )}

      {undoing && (
        <ConfirmSheet title="¿Deshacer la importación?" confirmLabel="Deshacer" requireText="DESHACER"
          onConfirm={undo} onCancel={() => setUndoing(null)}>
          <p>Elimina los extintores creados con "{undoing.fileName}", incluidos los cambios y fotos que les hayan hecho después. No se puede recuperar.</p>
        </ConfirmSheet>
      )}
      <AppFooter />
    </div>
  )
}
