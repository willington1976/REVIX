import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { getDocs } from 'firebase/firestore'
import { extinguishersCol } from '../lib/paths'
import { alertChecks, LEVEL_LABEL } from '../utils/expiry'
import { useAuth } from '../contexts/AuthContext'
import { ActionButton, Icon, Num, PlatePicture, StatusPlate } from './ui'
import { formatDate } from '../utils/formatDate'
import { plural } from '../utils/plural'

const LEVEL_PLATE = { vencido:'exp', critico:'due', advertencia:'due' }
const MAX_ROWS = 5 // con más extintores en un estado se muestra el resumen
const CAUSE = { agent: ['recarga', 'recargas'], hydro: ['prueba hidrostática', 'pruebas hidrostáticas'] }

// Agrupa las alertas (una por vencimiento) por extintor, conservando el orden por urgencia.
function byExtinguisher(alerts) {
  const map = new Map()
  alerts.forEach(a => map.set(a.id, [...(map.get(a.id) || []), a]))
  return [...map.values()] // cada grupo empieza por su vencimiento más crítico
}

function causeSummary(checks, level) {
  return Object.entries(CAUSE).map(([kind, [one, many]]) => {
    const n = checks.filter(c => c.kind === kind).length
    const state = level === 'vencido' ? plural(n, 'vencida', 'vencidas') : 'por vencer'
    return n ? `${n} ${plural(n, one, many)} ${state}` : ''
  }).filter(Boolean).join(' · ')
}

function AlertRow({ a, types = a.type }) {
  return (
    <div data-row className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-line">
      <div className="min-w-0">
        <p className="font-cond text-[19px] leading-tight">{a.name}</p>
        <p className="text-[14px] text-ink-2">{a.zone} · {types}</p>
        <p className="text-[14px] text-ink-2">Vence: <Num>{formatDate(a.date)}</Num></p>
      </div>
      <div className="shrink-0 flex flex-col items-end gap-1">
        <StatusPlate status={LEVEL_PLATE[a.level]} label={LEVEL_LABEL[a.level]} />
        <p className="text-[14px] font-medium">
          <Num>{a.daysLeft < 0 ? `${Math.abs(a.daysLeft)} ${plural(Math.abs(a.daysLeft), 'día', 'días')} vencido` : `${a.daysLeft} ${plural(a.daysLeft, 'día', 'días')}`}</Num>
        </p>
      </div>
    </div>
  )
}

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
          id: d.id,
          kind: c.kind,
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
        const worst = byExtinguisher(found).map(g => g[0])
        const vencidos = worst.filter(a => a.level === 'vencido').length
        const criticos = worst.filter(a => a.level === 'critico').length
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

  // Cada extintor cuenta una sola vez, en el estado de su peor vencimiento
  const groups = byExtinguisher(alerts)
  const inState = (level) => groups.filter(g => g[0].level === level)
  const vencidos     = inState('vencido').length
  const criticos     = inState('critico').length
  const advertencias = inState('advertencia').length
  const headStatus = vencidos > 0 ? 'exp' : 'due'

  return (
    <div className={`mb-3 bg-surface border rounded-xl overflow-hidden ${vencidos > 0 ? 'border-red' : 'border-yellow'}`}>

      {/* Encabezado */}
      <button onClick={() => setExpanded(p=>!p)} aria-expanded={expanded}
        className={`w-full min-h-16 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left ${vencidos > 0 ? 'bg-red-soft text-red' : 'bg-yellow-soft text-yellow-ink'}`}>
        <div className="flex items-center gap-3 min-w-0">
          <PlatePicture status={headStatus} className="size-5" />
          <div className="min-w-0">
            <p className="sentence font-medium text-[16px] leading-tight">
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
          <span className="font-title text-[24px] leading-none num">{groups.length}</span>
          <Icon name="down" size={20} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {/* Detalle */}
      {expanded && (
        <div>
          {['vencido', 'critico', 'advertencia'].map(level => {
            const state = inState(level)
            if (state.length <= MAX_ROWS) return state.flat().map(a => <AlertRow key={`${a.id}-${a.kind}`} a={a} />)
            const atLevel = (g) => g.filter(c => c.level === level)
            return (
              <div key={level}>
                <p className="px-3.5 py-2.5 border-b border-line font-medium text-[15px]">{causeSummary(state.flatMap(atLevel), level)}</p>
                {state.slice(0, MAX_ROWS).map(g => <AlertRow key={g[0].id} a={g[0]} types={atLevel(g).map(c => c.type).join(' y ')} />)}
                <ActionButton as={Link} variant="text" className="border-b border-line"
                  to={`/extinguishers?filter=${level === 'vencido' ? 'expired' : 'warning'}`}>
                  Ver todos
                </ActionButton>
              </div>
            )
          })}
          <button onClick={() => setDismissed(true)} className="w-full min-h-12 font-medium text-[15px] underline underline-offset-4">
            Descartar por hoy
          </button>
        </div>
      )}
    </div>
  )
}
