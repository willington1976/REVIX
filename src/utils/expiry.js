// Lógica ÚNICA de vencimientos (frontend). functions/index.js replica estas
// reglas porque las Cloud Functions se despliegan por separado: si cambias
// umbrales o intervalos aquí, cámbialos allí también (ver functions/index.js).
import { defaultHydroYears } from './extinguisherTypes.js'

export const CRITICAL_DAYS = 30
export const WARNING_DAYS = 60
const DAY_MS = 1000 * 60 * 60 * 24

// Días hasta una fecha 'YYYY-MM-DD' (negativo = ya venció). null si no hay fecha.
export function daysUntil(date, now = new Date()) {
  if (!date) return null
  const t = new Date(date).getTime()
  if (Number.isNaN(t)) return null
  return Math.ceil((t - now.getTime()) / DAY_MS)
}

// vencido: < 0 · crítico: <= 30 · advertencia: <= 60 · ok: > 60 · none: sin fecha
export function levelFor(days) {
  if (days === null || days === undefined) return 'none'
  if (days < 0) return 'vencido'
  if (days <= CRITICAL_DAYS) return 'critico'
  if (days <= WARNING_DAYS) return 'advertencia'
  return 'ok'
}

export const LEVEL_LABEL = {
  vencido: 'VENCIDO',
  critico: '< 30 DÍAS',
  advertencia: '< 60 DÍAS',
  ok: 'AL DÍA',
  none: 'SIN FECHA',
}

// Orden de gravedad (mayor = peor)
export const LEVEL_RANK = { none: 0, ok: 0, advertencia: 1, critico: 2, vencido: 3 }

export function hydroIntervalYears(ext) {
  const n = Number(ext?.hydroIntervalYears)
  return ext?.hydroIntervalYears !== '' && Number.isFinite(n) && n > 0
    ? n
    : defaultHydroYears(ext?.type)
}

// Fecha ('YYYY-MM-DD') en que vence la prueba hidrostática, o null.
export function hydroExpiryDate(ext) {
  if (!ext?.lastHydroTest) return null
  const d = new Date(ext.lastHydroTest)
  if (Number.isNaN(d.getTime())) return null
  d.setUTCFullYear(d.getUTCFullYear() + hydroIntervalYears(ext))
  return d.toISOString().split('T')[0]
}

// Controles con fecha de un extintor: agente y prueba hidrostática.
export function expiryChecks(ext, now = new Date()) {
  const checks = []
  if (ext?.expiryDate) {
    const days = daysUntil(ext.expiryDate, now)
    checks.push({ kind: 'agent', label: 'Agente extintor', short: 'Agente', date: ext.expiryDate, days, level: levelFor(days) })
  }
  const hydroDate = hydroExpiryDate(ext)
  if (hydroDate) {
    const days = daysUntil(hydroDate, now)
    checks.push({ kind: 'hydro', label: 'Prueba hidrostática', short: 'Hidrost.', date: hydroDate, days, level: levelFor(days) })
  }
  return checks
}

// Controles que requieren atención (vencido, crítico o advertencia).
export function alertChecks(ext, now = new Date()) {
  return expiryChecks(ext, now).filter(c => c.days <= WARNING_DAYS)
}

// Peor estado del extintor: { level, kind, label, days } (level 'none' si no hay fechas).
export function worstStatus(ext, now = new Date()) {
  const checks = expiryChecks(ext, now)
  if (checks.length === 0) return { level: 'none', kind: null, label: '', days: null }
  const w = checks.reduce((a, b) => (b.days < a.days ? b : a))
  return { level: w.level, kind: w.kind, label: w.short, days: w.days }
}
