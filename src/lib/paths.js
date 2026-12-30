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

// Archivo de los eliminados definitivamente: copia del extintor, solo lectura.
export const purgedCol = (orgId) => collection(orgDoc(orgId), 'purgedExtinguishers')
export const purgedDoc = (orgId, extId) => doc(purgedCol(orgId), extId)

export const reportsCol = (orgId) => collection(orgDoc(orgId), 'reports')
export const reportDoc = (orgId, reportId) => doc(reportsCol(orgId), reportId)

// Borrador de la inspección en curso: uno por usuario (organizations/{orgId}/drafts/{uid}).
// La ruta antigua drafts/current (uno por empresa) ya no se lee.
export const draftDoc = (orgId, uid) => doc(collection(orgDoc(orgId), 'drafts'), uid)

// Plantillas oficiales de formato. templateDoc() sin id crea una referencia nueva.
export const templatesCol = () => collection(db, 'formatTemplates')
export const templateDoc = (id) => (id ? doc(templatesCol(), id) : doc(templatesCol()))
export const templateUsageDoc = (id) => doc(db, 'templateUsage', id)

export const usersCol = () => collection(db, 'users')
export const userDoc = (uid) => doc(db, 'users', uid)

// ── Storage ─────────────────────────────────────────────
// Rutas (no referencias): la cola de fotos guarda la ruta destino y sube cuando hay conexión.
export const extinguisherPhotoPath = (orgId, extId, type) =>
  `organizations/${orgId}/extinguishers/${extId}_${type}`

// Determinista por informe + extintor: el informe guarda esta ruta (photoPath) desde el principio,
// así no hay que editar el informe después (el inspector no puede) y reintentar es idempotente.
export const inspectionPhotoPath = (orgId, reportId, extId) =>
  `organizations/${orgId}/inspections/${reportId}_${extId}.jpg`

// Logo del encabezado del PDF (PNG o JPEG, máx. 1 MB). `file` lleva marca de tiempo: nunca se
// sobrescribe, porque cada informe guarda la URL del logo con el que se emitió.
export const brandingLogoRef = (orgId, file) =>
  ref(storage, `organizations/${orgId}/branding/${file}`)
export const templateLogoRef = (templateId, file) =>
  ref(storage, `formatTemplates/${templateId}/${file}`)
