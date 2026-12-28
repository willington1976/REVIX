import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { onToast } from '../lib/toast'
import { subscribe, pendingSummary } from '../lib/photoQueue'
import { retryAndSync } from '../lib/photoSync'
import { plural } from '../utils/plural'
import { Icon, Num, PlatePicture } from './ui'
import { errorText } from '../lib/errorText'

// Avisos (toast) y estado de la cola de fotos: "N fotos pendientes por subir" y fotos con error.
export default function SyncStatus() {
  const { user } = useAuth()
  const [msg, setMsg] = useState(null)
  const [sum, setSum] = useState({ pending: 0, errors: 0, items: [] })

  useEffect(() => {
    let timer
    const off = onToast(({ message, ms }) => { setMsg(message); clearTimeout(timer); timer = setTimeout(() => setMsg(null), ms) })
    return () => { off(); clearTimeout(timer) }
  }, [])

  useEffect(() => {
    if (!user) return
    let alive = true
    const refresh = () => pendingSummary(user.uid).then(s => { if (alive) setSum(s) }).catch(() => {})
    refresh()
    const off = subscribe(refresh)
    return () => { alive = false; off() }
  }, [user])

  const errored = sum.items.filter(e => e.status === 'error')
  const box = 'fixed inset-x-2 app-width-inset z-[150] px-3 py-2 text-[14px] font-medium'
  return (
    <>
      {msg && (
        <div role="status" className={`${box} bottom-[calc(156px+var(--bottom-action,0px))] bg-surface border border-card rounded-md flex items-start gap-2`}>
          <PlatePicture status="ok" className="size-4 mt-0.5" />
          <span>{msg}</span>
        </div>
      )}
      {user && (sum.pending > 0 || sum.errors > 0) && (
        <div role="status" className={`${box} bottom-[calc(76px+var(--bottom-action,0px))] alert-warn`}>
          {sum.pending > 0 && (
            <div className="flex items-center gap-2">
              <Icon name="cloudoff" size={18} />
              <span><Num>{`${sum.pending}`}</Num> {plural(sum.pending, 'foto pendiente', 'fotos pendientes')} por subir</span>
            </div>
          )}
          {errored.map(e => (
            <div key={e.id} className="flex items-center justify-between gap-2 mt-1 alert-danger px-2 py-1">
              <span className="truncate">
                Error al subir foto ({e.storagePath.split('/').pop()}): {e.lastError ? errorText(e.lastError) : 'falló 3 veces'}
              </span>
              <button onClick={() => retryAndSync(e.id, user.uid)}
                className="shrink-0 min-h-12 px-3 bg-surface border border-red-line rounded-md">
                Reintentar
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
