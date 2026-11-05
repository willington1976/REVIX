import { useState, useEffect } from 'react'
import { getDocs } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { alertChecks, LEVEL_LABEL } from '../utils/expiry'
import { useAuth } from '../contexts/AuthContext'

export default function AlertsBanner() {
  const { orgId } = useAuth()
  const [alerts, setAlerts] = useState([])
  const [expanded, setExpanded] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!orgId || dismissed) return
    loadAlerts()
  }, [orgId])

  const loadAlerts = async () => {
    try {
      const now = new Date()
      const extSnap = await getDocs(extinguishersCol(orgId))

      const found = []
      extSnap.docs.forEach(d => {
        const ext = d.data()
        alertChecks(ext, now).forEach(c => found.push({
          serial: ext.serial,
          zone: ext.zone,
          type: c.label,
          date: c.date,
          daysLeft: c.days,
          level: c.level,
        }))
      })

      // Sort: vencidos first, then criticos, then advertencias
      found.sort((a,b) => a.daysLeft - b.daysLeft)
      setAlerts(found)

      // Show browser notification if permission granted
      if (found.length > 0 && Notification.permission === 'granted') {
        const vencidos = found.filter(a => a.level === 'vencido').length
        const criticos = found.filter(a => a.level === 'critico').length
        if (vencidos > 0 || criticos > 0) {
          new Notification('REVIX — Alerta de vencimiento', {
            body: vencidos > 0
              ? `${vencidos} extintor(es) VENCIDO(S) en ${orgId}`
              : `${criticos} extintor(es) por vencer en ${orgId}`,
            icon: '/pwa-192x192.png',
            tag: 'revix-expiry'
          })
        }
      }
    } catch(err) {
      console.error('Error loading alerts:', err)
    }
  }

  if (alerts.length === 0 || dismissed) return null

  const vencidos     = alerts.filter(a => a.level === 'vencido').length
  const criticos     = alerts.filter(a => a.level === 'critico').length
  const advertencias = alerts.filter(a => a.level === 'advertencia').length

  const bannerColor = vencidos > 0 ? '#DC2626' : criticos > 0 ? '#D97706' : '#2563EB'
  const bannerBg    = vencidos > 0 ? '#450A0A' : criticos > 0 ? '#1C1A07' : '#0F1E3D'

  const LEVEL_COLOR = { vencido:'#DC2626', critico:'#D97706', advertencia:'#2563EB' }
  const levelLabel = (level) => ({ text: LEVEL_LABEL[level], color: LEVEL_COLOR[level] })

  return (
    <div className="mx-4 mb-3 rounded-xl overflow-hidden border"
         style={{background:bannerBg, borderColor:bannerColor+'44'}}>

      {/* Header */}
      <button onClick={() => setExpanded(p=>!p)}
        className="w-full px-4 py-3 flex items-center justify-between text-left">
        <div className="flex items-center gap-2">
          <span className="text-lg">
            {vencidos > 0 ? '🔴' : criticos > 0 ? '🟠' : '🟡'}
          </span>
          <div>
            <p className="font-mono text-xs font-bold" style={{color:bannerColor}}>
              {vencidos > 0
                ? `${vencidos} EXTINTOR${vencidos>1?'ES':''} VENCIDO${vencidos>1?'S':''}`
                : criticos > 0
                ? `${criticos} EXTINTOR${criticos>1?'ES':''} POR VENCER (< 30 días)`
                : `${advertencias} EXTINTOR${advertencias>1?'ES':''} PRÓXIMOS A VENCER`
              }
            </p>
            <p className="font-mono text-[10px] text-slate-500 mt-0.5">
              {orgId} · Toca para ver detalles
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg font-bold" style={{color:bannerColor}}>
            {alerts.length}
          </span>
          <svg width="16" height="16" fill="none" stroke={bannerColor} strokeWidth="2" viewBox="0 0 24 24"
               style={{transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition:'0.2s'}}>
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
      </button>

      {/* Detail list */}
      {expanded && (
        <div className="px-4 pb-3 space-y-2 border-t border-white/5">
          {alerts.map((a, i) => {
            const lbl = levelLabel(a.level)
            return (
              <div key={i} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                <div>
                  <p className="font-mono text-xs font-bold text-white">{a.serial}</p>
                  <p className="font-mono text-[10px] text-slate-500">{a.zone} · {a.type}</p>
                  <p className="font-mono text-[10px] text-slate-600">Vence: {a.date}</p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-[10px] font-bold px-2 py-1 rounded"
                        style={{background:lbl.color+'22', color:lbl.color}}>
                    {lbl.text}
                  </span>
                  <p className="font-mono text-[10px] text-slate-600 mt-1">
                    {a.daysLeft < 0 ? `${Math.abs(a.daysLeft)} días vencido` : `${a.daysLeft} días`}
                  </p>
                </div>
              </div>
            )
          })}
          <button onClick={() => setDismissed(true)}
            className="w-full font-mono text-[10px] text-slate-600 hover:text-slate-400 pt-1">
            Descartar por hoy
          </button>
        </div>
      )}
    </div>
  )
}
