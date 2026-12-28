import { worstStatus } from '../utils/expiry'
import { plural } from '../utils/plural'

// Notificación del navegador al abrir Hoy. Cada extintor cuenta una vez, en su peor estado.
export function notifyExpiry(extinguishers, orgName) {
  if (globalThis.Notification?.permission !== 'granted') return
  const levels = extinguishers.map(e => worstStatus(e).level)
  const vencidos = levels.filter(l => l === 'vencido').length
  const criticos = levels.filter(l => l === 'critico').length
  if (!vencidos && !criticos) return
  const where = orgName || 'tu organización'
  try {
    new Notification('REVIX — Alerta de vencimiento', {
      body: vencidos
        ? `${vencidos} ${plural(vencidos, 'extintor vencido', 'extintores vencidos')} en ${where}`
        : `${criticos} ${plural(criticos, 'extintor', 'extintores')} por vencer en ${where}`,
      icon: '/pwa-192x192.png',
      tag: 'revix-expiry',
    })
  } catch (err) { console.error(err) } // Chrome en Android no permite el constructor
}
