import { APP_TIMEZONE, dateKey } from './dates.js'
import { plural } from './plural.js'

const monthName = new Intl.DateTimeFormat('es-CO', { timeZone: APP_TIMEZONE, month: 'long' })

export function monthInfo(now = new Date()) {
  const [y, m, d] = dateKey(now).split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const prefix = `${y}-${String(m).padStart(2, '0')}`
  return { name: monthName.format(now), firstDay: `${prefix}-01`, lastDay: `${prefix}-${last}`, daysLeft: last - d }
}

export const daysLeftLabel = (n) => (n ? `${plural(n, 'Falta', 'Faltan')} ${n} ${plural(n, 'día', 'días')}` : 'Último día')

// "X de Y equipos": Y = activos de la sede (matches); X = los de Y que están en algún informe del mes.
export function coverage(extinguishers, reports, matches = () => true) {
  const inspected = new Set(reports.flatMap(r => (r.items || []).map(i => i.extinguisherId)))
  const active = extinguishers.filter(e => e.active !== false && matches(e))
  return { done: active.filter(e => inspected.has(e.id)).length, total: active.length }
}
