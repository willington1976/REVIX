import { onSchedule } from 'firebase-functions/v2/scheduler'
import { setGlobalOptions } from 'firebase-functions/v2'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { runExpiryAlerts } from './runAlerts.js'

initializeApp()

setGlobalOptions({ region: 'us-central1' })

// Todos los días a las 6:00 a. m. hora de Colombia (UTC-5 = 11:00 UTC).
// Recorre las organizaciones ACTIVAS y avisa solo a los admin e inspectores de cada una.
export const checkExtinguisherExpiry = onSchedule('0 11 * * *', async () => {
  await runExpiryAlerts({ db: getFirestore(), messaging: getMessaging() })
})
