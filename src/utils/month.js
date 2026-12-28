// El mes de la inspección se cuenta en hora de Colombia, no en la del dispositivo.
import { plural } from './plural.js'

const TZ = 'America/Bogota'
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const monthName = new Intl.DateTimeFormat('es-CO', { timeZone: TZ, month: 'long' })

export function monthInfo(now = new Date()) {
  const [y, m, d] = ymd.format(now).split('-').map(Number)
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
