import { useState, useEffect } from 'react'
import { getDocs } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { alertChecks, LEVEL_LABEL } from '../utils/expiry'
import { useAuth } from '../contexts/AuthContext'
import { Icon, Num, PlatePicture, StatusPlate } from './ui'
import { formatDate } from '../utils/formatDate'
import { plural } from '../utils/plural'

export default function AlertsBanner() {
  const { orgId, orgName } = useAuth()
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
          name: ext.placa || ext.serial,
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
              ? `${vencidos} ${plural(vencidos, 'extintor VENCIDO', 'extintores VENCIDOS')} en ${orgName || 'tu organización'}`
              : `${criticos} ${plural(criticos, 'extintor', 'extintores')} por vencer en ${orgName || 'tu organización'}`,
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

  const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due' }
  const headStatus = vencidos > 0 ? 'exp' : 'due'

  return (
    <div className={`mb-3 bg-card border-2 rounded-md overflow-hidden ${vencidos > 0 ? 'border-red' : 'border-ink'}`}>

      {/* Encabezado */}
      <button onClick={() => setExpanded(p=>!p)} aria-expanded={expanded}
        className="w-full min-h-16 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left">
        <div className="flex items-center gap-3 min-w-0">
          <PlatePicture status={headStatus} className="size-9" />
          <div className="min-w-0">
            <p className="font-cond font-bold text-[17px] leading-tight uppercase tracking-wide">
              {vencidos > 0
                ? `${vencidos} ${plural(vencidos, 'EXTINTOR VENCIDO', 'EXTINTORES VENCIDOS')}`
                : criticos > 0
                ? `${criticos} ${plural(criticos, 'EXTINTOR', 'EXTINTORES')} POR VENCER (< 30 días)`
                : `${advertencias} ${plural(advertencias, 'EXTINTOR PRÓXIMO', 'EXTINTORES PRÓXIMOS')} A VENCER`
              }
            </p>
            <p className="text-[14px] text-ink-2">{orgName ? `${orgName} · ` : ''}Toca para ver detalles</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-cond-x font-extrabold text-[32px] leading-none tabular-nums">{alerts.length}</span>
          <Icon name="down" className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {/* Detalle */}
      {expanded && (
        <div className="border-t-2 border-ink">
          {alerts.map((a, i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-rule">
              <div className="min-w-0">
                <p className="font-cond font-bold text-[20px] leading-tight tabular-nums">{a.name}</p>
                <p className="text-[14px] text-ink-2">{a.zone} · {a.type}</p>
                <p className="text-[14px] text-ink-2">Vence: <Num>{formatDate(a.date)}</Num></p>
              </div>
              <div className="shrink-0 flex flex-col items-end gap-1">
                <StatusPlate status={LEVEL_PLATE[a.level]} label={LEVEL_LABEL[a.level]} />
                <p className="text-[14px] font-bold">
                  <Num>{a.daysLeft < 0 ? `${Math.abs(a.daysLeft)} ${plural(Math.abs(a.daysLeft), 'día', 'días')} vencido` : `${a.daysLeft} ${plural(a.daysLeft, 'día', 'días')}`}</Num>
                </p>
              </div>
            </div>
          ))}
          <button onClick={() => setDismissed(true)} className="w-full min-h-14 font-bold text-[16px] underline underline-offset-4">
            Descartar por hoy
          </button>
        </div>
      )}
    </div>
  )
}
