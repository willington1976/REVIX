// Única fuente de verdad de las rutas de Firestore y Storage.
// Modelo: organizations/{orgId}/{sites|extinguishers|reports|drafts}
import { collection, doc } from 'firebase/firestore'
import { ref } from 'firebase/storage'
import { db, storage } from '../firebase'

// ── Firestore ───────────────────────────────────────────
export const orgsCol = () => collection(db, 'organizations')
export const orgDoc = (orgId) => doc(db, 'organizations', orgId)

export const sitesCol = (orgId) => collection(orgDoc(orgId), 'sites')
export const siteDoc = (orgId, siteId) => doc(sitesCol(orgId), siteId)

export const extinguishersCol = (orgId) => collection(orgDoc(orgId), 'extinguishers')
export const extinguisherDoc = (orgId, extId) => doc(extinguishersCol(orgId), extId)

export const reportsCol = (orgId) => collection(orgDoc(orgId), 'reports')
export const reportDoc = (orgId, reportId) => doc(reportsCol(orgId), reportId)

// Borrador de la inspección en curso
export const draftDoc = (orgId) => doc(collection(orgDoc(orgId), 'drafts'), 'current')

export const usersCol = () => collection(db, 'users')
export const userDoc = (uid) => doc(db, 'users', uid)

// ── Storage ─────────────────────────────────────────────
export const extinguisherPhotoRef = (orgId, extId, type) =>
  ref(storage, `organizations/${orgId}/extinguishers/${extId}_${type}`)

export const inspectionPhotoRef = (orgId, serial) =>
  ref(storage, `organizations/${orgId}/inspections/${Date.now()}_${serial}`)

// Logo de la organización para el encabezado del PDF (PNG o JPEG, máx. 1 MB)
export const brandingLogoRef = (orgId, ext) =>
  ref(storage, `organizations/${orgId}/branding/logo.${ext}`)
