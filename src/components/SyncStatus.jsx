import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { onToast } from '../lib/toast'
import { subscribe, pendingSummary } from '../lib/photoQueue'
import { retryAndSync } from '../lib/photoSync'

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
  const box = { position:'fixed', left:8, right:8, zIndex:150, borderRadius:10, padding:'8px 12px',
                fontFamily:'JetBrains Mono,monospace', fontSize:11 }
  return (
    <>
      {msg && (
        <div role="status" style={{...box, bottom:84, background:'#052E16', border:'1px solid rgba(74,222,128,0.4)', color:'#4ADE80'}}>
          {msg}
        </div>
      )}
      {user && (sum.pending > 0 || sum.errors > 0) && (
        <div role="status" style={{...box, bottom:40, background:'#1C1A07', border:'1px solid rgba(252,211,77,0.4)', color:'#FCD34D'}}>
          {sum.pending > 0 && <div>{sum.pending} {sum.pending === 1 ? 'foto pendiente' : 'fotos pendientes'} por subir</div>}
          {errored.map(e => (
            <div key={e.id} style={{display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, color:'#FCA5A5', marginTop:4}}>
              <span style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>
                Error al subir foto ({e.storagePath.split('/').pop()}): {e.lastError || 'falló 3 veces'}
              </span>
              <button onClick={() => retryAndSync(e.id, user.uid)}
                style={{flexShrink:0, border:'1px solid #FCA5A5', background:'transparent', color:'#FCA5A5', borderRadius:6, padding:'2px 8px', cursor:'pointer'}}>
                Reintentar
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
