import { onSchedule } from 'firebase-functions/v2/scheduler'
import { setGlobalOptions } from 'firebase-functions/v2'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { collectAlerts, isOrgActive, recipientsFor, buildMessage, LEVEL_COLOR } from './alerts.js'

initializeApp()
const db = getFirestore()

setGlobalOptions({ region: 'us-central1' })

// Todos los días a las 6:00 a. m. hora de Colombia (UTC-5 = 11:00 UTC).
// Recorre las organizaciones ACTIVAS y avisa solo a los admin e inspectores de cada una.
export const checkExtinguisherExpiry = onSchedule('0 11 * * *', async () => {
  const now = new Date()
  const orgsSnap = await db.collection('organizations').get()
  const usersSnap = await db.collection('users').get()
  const users = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }))

  let orgsProcessed = 0, alertsTotal = 0, sent = 0

  for (const orgDoc of orgsSnap.docs) {
    const org = orgDoc.data()
    if (!isOrgActive(org)) continue
    orgsProcessed++

    const extSnap = await orgDoc.ref.collection('extinguishers').get()
    const alerts = collectAlerts(extSnap.docs.map(d => d.data()), now)
    alertsTotal += alerts.length

    const message = buildMessage(org.name || orgDoc.id, alerts)
    if (!message) continue

    for (const user of recipientsFor(orgDoc.id, users)) {
      try {
        await getMessaging().send({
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
          apns: { payload: { aps: { badge: alerts.length, ...(message.level === 'vencido' ? { sound: 'default' } : {}) } } },
        })
        sent++
      } catch (err) {
        // Token vencido: se elimina para no volver a intentarlo
        if (err.code === 'messaging/registration-token-not-registered') {
          await db.collection('users').doc(user.id).update({ fcmToken: null })
        }
        console.error(`Error enviando a ${user.id} (${orgDoc.id}):`, err.message)
      }
    }
  }

  console.log(`Listo. ${orgsProcessed} organizaciones activas, ${alertsTotal} alertas, ${sent} notificaciones enviadas.`)
})
