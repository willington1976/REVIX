#!/usr/bin/env node
// Ejecuta la lógica REAL de la alerta diaria (functions/runAlerts.js) contra el emulador de Firestore.
// FCM no existe en el emulador: el envío se simula y se imprime qué notificación recibiría cada usuario.
import { requireEmulator } from './emu-env.mjs'
import { syncShared } from './sync-functions-shared.mjs'
import { todayKey } from '../src/utils/dates.js'

const project = requireEmulator('run-alerts-emulator')
syncShared()

const { initializeApp } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
const { runExpiryAlerts } = await import('../functions/runAlerts.js')

initializeApp({ projectId: project })
const db = getFirestore()
const sent = []
const messaging = { send: async (msg) => { sent.push(msg) } }

const quiet = () => {}
const summary = await runExpiryAlerts({ db, messaging, log: quiet })

const emails = Object.fromEntries((await db.collection('users').get()).docs.map(d => [d.id, d.data().email]))
const roles = Object.fromEntries((await db.collection('users').get()).docs.map(d => [d.id, d.data().role]))

console.log(`\nAlertas (emulador, proyecto ${project}) — ${todayKey()}`)
console.log(`Organizaciones activas revisadas: ${summary.orgsProcessed}${summary.orgsSkipped.length ? ` · ignoradas por inactivas: ${summary.orgsSkipped.join(', ')}` : ''}`)
for (const o of summary.orgs) {
  console.log(`\n▸ ${o.name} (${o.orgId}) — ${o.alerts.length} alertas`)
  for (const a of o.alerts) {
    console.log(`    ${a.level.toUpperCase().padEnd(11)} ${a.serial}  ${a.type.padEnd(20)} vence ${a.date}  (${a.daysLeft} días)`)
  }
  console.log(`  Destinatarios: ${o.recipients.map(id => `${emails[id]} [${roles[id]}]`).join(', ') || '(ninguno)'}`)
}
console.log(`\nNotificaciones que se enviarían (${sent.length}):`)
sent.forEach(m => {
  const uid = m.token.replace('fake-token-', '')
  console.log(`  → ${emails[uid]} [${roles[uid]}]\n      título: ${m.notification.title}\n      texto:  ${m.notification.body}\n      data:   ${JSON.stringify(m.data)}`)
})
const sa = Object.keys(roles).filter(id => roles[id] === 'superadmin')
const leaked = sent.filter(m => sa.includes(m.token.replace('fake-token-', '')))
console.log(`\nSuperadmin con token en la base: ${sa.length} · recibió notificación: ${leaked.length === 0 ? 'NO (correcto)' : 'SÍ ✗'}`)
if (leaked.length) process.exit(1)
