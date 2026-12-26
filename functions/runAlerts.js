// Orquestación de la alerta diaria. Recibe `db` (Firestore admin) y `messaging` por parámetro:
// en producción son los reales (index.js); en pruebas locales, el emulador y un envío simulado.
import { collectAlerts, isOrgActive, recipientsFor, buildMessage, worstPerExtinguisher, LEVEL_COLOR } from './alerts.js'

export async function runExpiryAlerts({ db, messaging, now = new Date(), log = console.log, logError = console.error }) {
  const orgsSnap = await db.collection('organizations').get()
  const usersSnap = await db.collection('users').get()
  const users = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }))

  const summary = { orgsProcessed: 0, orgsSkipped: [], orgsFailed: [], alerts: 0, sent: 0, orgs: [] }

  for (const orgDoc of orgsSnap.docs) {
    // Una organización con error no detiene a las demás
    try {
    const org = orgDoc.data()
    if (!isOrgActive(org)) { summary.orgsSkipped.push(orgDoc.id); continue }
    summary.orgsProcessed++

    const extSnap = await orgDoc.ref.collection('extinguishers').get()
    const alerts = collectAlerts(extSnap.docs.map(d => d.data()), now)
    summary.alerts += alerts.length

    const message = buildMessage(org.name || 'tu organización', alerts)
    const recipients = message ? recipientsFor(orgDoc.id, users) : []
    summary.orgs.push({ orgId: orgDoc.id, name: org.name || orgDoc.id, alerts, message, recipients: recipients.map(u => u.id) })
    if (!message) continue

    for (const user of recipients) {
      try {
        await messaging.send({
          token: user.fcmToken,
          notification: { title: message.title, body: message.body },
          data: { orgId: orgDoc.id, type: 'expiry_alert' },
          android: {
            notification: {
              channelId: 'revix-alerts',
              priority: message.level === 'vencido' ? 'high' : 'default',
              color: LEVEL_COLOR[message.level],
            },
          },
          apns: { payload: { aps: { badge: worstPerExtinguisher(alerts).length, ...(message.level === 'vencido' ? { sound: 'default' } : {}) } } },
        })
        summary.sent++
      } catch (err) {
        // Token vencido: se elimina para no volver a intentarlo
        if (err.code === 'messaging/registration-token-not-registered') {
          await db.collection('users').doc(user.id).update({ fcmToken: null })
        }
        logError(`Error enviando a ${user.id} (${orgDoc.id}):`, err.message)
      }
    }
    } catch (err) {
      summary.orgsFailed.push(orgDoc.id)
      logError(`Error procesando la organización ${orgDoc.id}:`, err)
    }
  }

  log(`Listo. ${summary.orgsProcessed} organizaciones activas, ${summary.orgsFailed.length} con error (${summary.orgsFailed.join(', ') || 'ninguna'}), ${summary.alerts} alertas, ${summary.sent} notificaciones enviadas.`)
  return summary
}
