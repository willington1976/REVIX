import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onCall } from 'firebase-functions/v2/https'
import { setGlobalOptions } from 'firebase-functions/v2'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { runExpiryAlerts } from './runAlerts.js'
import { createUserCore, setUserDisabledCore, deleteUserCore, listSignersCore } from './users.js'
import { normalizeOrgDataCore } from './normalizeData.js'
import { migrateCatalogCore } from './migrateCatalog.js'
import { importExtinguishersCore, undoImportCore } from './importInventory.js'

initializeApp()

setGlobalOptions({ region: 'us-central1' })

// Todos los días a las 6:00 a. m. hora de Colombia (UTC-5 = 11:00 UTC).
// Recorre las organizaciones ACTIVAS y avisa solo a los admin e inspectores de cada una.
export const checkExtinguisherExpiry = onSchedule('0 11 * * *', async () => {
  await runExpiryAlerts({ db: getFirestore(), messaging: getMessaging() })
})

// Gestión de usuarios: solo desde el servidor. Ver users.js para las validaciones.
const run = (core) => (req) => core({ db: getFirestore(), auth: getAuth(), caller: req.auth, data: req.data })
// App Check obligatorio solo con ENFORCE_APP_CHECK=true en functions/.env (apagado por defecto:
// se enciende después de revisar las métricas; ver docs/SEGURIDAD.md).
const options = { enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' }
export const createOrgUser = onCall(options, run(createUserCore))
export const setOrgUserDisabled = onCall(options, run(setUserDisabledCore))
export const deleteOrgUser = onCall(options, run(deleteUserCore))
export const listOrgSigners = onCall(options, run(listSignersCore))
export const normalizeOrgData = onCall(options, run(normalizeOrgDataCore))
export const migrateCatalog = onCall(options, run(migrateCatalogCore))
// Importación de inventario desde Excel. Ver importInventory.js.
const withFieldValue = (core) => (req) => core({ db: getFirestore(), fv: FieldValue, caller: req.auth, data: req.data })
export const importExtinguishers = onCall(options, withFieldValue(importExtinguishersCore))
export const undoImport = onCall(options, withFieldValue(undoImportCore))
