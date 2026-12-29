// Lógica pura de la alerta diaria (sin Firebase, para poder probarla).
// Los vencimientos salen de ./shared/expiry.js, copia exacta de src/utils/expiry.js
// (scripts/sync-functions-shared.mjs): mismos umbrales e intervalos que la aplicación.
import { alertChecks } from './shared/expiry.js'

// Alertas de los extintores de UNA organización: [{ serial, zone, siteId, type, date, daysLeft, level }]
export function collectAlerts(extinguishers, now = new Date()) {
  return extinguishers.filter(ext => ext.deleted !== true).flatMap(ext =>
    alertChecks(ext, now).map(c => ({
      serial: ext.serial, zone: ext.zone, siteId: ext.siteId || '',
      type: c.label, date: c.date, daysLeft: c.days, level: c.level,
    })))
}

// Organizaciones a revisar: se ignoran las inactivas.
export const isOrgActive = (org) => org?.active !== false

// Usuarios que reciben la alerta de UNA organización: admin e inspectores activos con token.
// El superadmin nunca recibe alertas de organizaciones.
export function recipientsFor(orgId, users) {
  return users.filter(u =>
    u.orgId === orgId &&
    (u.role === 'admin' || u.role === 'inspector') &&
    u.active !== false &&
    !!u.fcmToken)
}

const plural = (n, one, many) => (n === 1 ? one : many)

const RANK = { advertencia: 1, critico: 2, vencido: 3 }

// Un extintor puede tener dos alertas (agente e hidrostática): se cuenta una vez, con su peor nivel.
export function worstPerExtinguisher(alerts) {
  const byKey = new Map()
  alerts.forEach((a, i) => {
    const key = a.serial ? `${a.siteId || ''}|${a.serial}` : `#${i}`
    const prev = byKey.get(key)
    if (!prev || RANK[a.level] > RANK[prev.level]) byKey.set(key, a)
  })
  return [...byKey.values()]
}

// Mensaje neutro de la notificación; null si no hay alertas.
// Cuenta EXTINTORES distintos, no alertas.
export function buildMessage(orgName, allAlerts) {
  const alerts = worstPerExtinguisher(allAlerts)
  const count = (lvl) => alerts.filter(a => a.level === lvl).length
  const vencidos = count('vencido'), criticos = count('critico'), advertencias = count('advertencia')
  if (alerts.length === 0) return null
  if (vencidos > 0) {
    return {
      level: 'vencido',
      title: `🔴 REVIX — ${vencidos} ${plural(vencidos, 'extintor vencido', 'extintores vencidos')}`,
      body: `Requiere acción inmediata en ${orgName}`,
    }
  }
  if (criticos > 0) {
    return {
      level: 'critico',
      title: `🟠 REVIX — ${criticos} ${plural(criticos, 'extintor por vencer', 'extintores por vencer')}`,
      body: `30 días o menos para vencer en ${orgName}`,
    }
  }
  return {
    level: 'advertencia',
    title: `🟡 REVIX — ${advertencias} ${plural(advertencias, 'extintor próximo a vencer', 'extintores próximos a vencer')}`,
    body: `Entre 30 y 60 días para vencer en ${orgName}`,
  }
}

export const LEVEL_COLOR = { vencido: '#DC2626', critico: '#D97706', advertencia: '#2563EB' }
