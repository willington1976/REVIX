import { APP_TIMEZONE, dateKey } from './dates.js'
import { plural } from './plural.js'

const monthName = new Intl.DateTimeFormat('es-CO', { timeZone: APP_TIMEZONE, month: 'long' })

export function monthInfo(now = new Date()) {
  const [y, m, d] = dateKey(now).split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const prefix = `${y}-${String(m).padStart(2, '0')}`
  return { name: monthName.format(now), firstDay: `${prefix}-01`, lastDay: `${prefix}-${last}`, daysLeft: last - d }
}

const longDay = new Intl.DateTimeFormat('es-CO', { timeZone: APP_TIMEZONE, weekday: 'long', day: 'numeric', month: 'long' })
// "Miércoles 30 de diciembre"
export const todayLabel = (now = new Date()) => {
  const s = longDay.format(now).replace(',', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const daysLeftLabel = (n) => (n ? `${plural(n, 'Falta', 'Faltan')} ${n} ${plural(n, 'día', 'días')}` : 'Último día')

// Estado de la tarjeta del mes: 'done' (completa), 'last' (3 días o menos) o 'open'.
export function monthState({ done, total }, daysLeft) {
  if (total > 0 && done >= total) return 'done'
  return done < total && daysLeft <= 3 ? 'last' : 'open'
}

// Fecha del informe con el que se llegó a Y (el primero, en orden, que completa la sede); null si no se sabe.
export function completedOn(extinguishers, reports, matches = () => true) {
  const missing = new Set(extinguishers.filter(e => e.active !== false && matches(e)).map(e => e.id))
  const created = (r) => r.createdAt?.seconds ?? Infinity // en cola: todavía sin hora del servidor
  const sorted = [...reports].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (created(a) - created(b) || 0))
  for (const r of sorted) {
    for (const i of r.items || []) missing.delete(i.extinguisherId)
    if (!missing.size) return r.date || null
  }
  return null
}

// "X de Y equipos": Y = activos de la sede (matches); X = los de Y que están en algún informe del mes.
export function coverage(extinguishers, reports, matches = () => true) {
  const inspected = new Set(reports.flatMap(r => (r.items || []).map(i => i.extinguisherId)))
  const active = extinguishers.filter(e => e.active !== false && matches(e))
  return { done: active.filter(e => inspected.has(e.id)).length, total: active.length }
}
