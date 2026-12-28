// Plantillas oficiales de formato (formatTemplates/{id}).
import { arrayRemove, arrayUnion, getDoc, getDocs, setDoc, serverTimestamp } from 'firebase/firestore'
import { uploadBytes, getDownloadURL } from 'firebase/storage'
import { templatesCol, templateDoc, templateLogoRef, templateUsageDoc } from './paths'
import { headerData, headerForm, logoExt, logoError } from '../utils/headerForm'
import { loadOrgBranding } from '../utils/branding'

export async function listTemplates() {
  const snap = await getDocs(templatesCol())
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}

// Cada logo va a una ruta nueva: los informes ya emitidos siguen apuntando al suyo.
export async function uploadTemplateLogo(templateId, file) {
  const r = templateLogoRef(templateId, `logo-${Date.now()}.${logoExt(file)}`)
  await uploadBytes(r, file, { contentType: file.type })
  return getDownloadURL(r)
}

// Copia el encabezado actual de una organización. Si su logo no se puede copiar, no se crea nada.
export async function templateFromOrg(org) {
  const ref = templateDoc()
  let logoUrl = ''
  if (org.logoUrl) {
    const res = await fetch(org.logoUrl)
    if (!res.ok) throw new Error(`No se pudo descargar el logo (HTTP ${res.status})`)
    const blob = await res.blob()
    const problem = logoError(blob)
    if (problem) throw new Error(problem)
    logoUrl = await uploadTemplateLogo(ref.id, blob)
  }
  const data = headerData(headerForm(org))
  const name = [data.formCode, data.formVersion && `v${data.formVersion}`].filter(Boolean).join(' ') || org.name
  await setDoc(ref, { name, logoUrl, ...data, createdAt: serverTimestamp() })
  return ref.id
}

// Encabezado vigente de una organización: el de su plantilla o el propio. -> objeto con logoUrl,
// formCode, formVersion, formApprovalDate y signatureLabels. Lanza si la plantilla no está disponible:
// es mejor no emitir que emitir con un encabezado que no es el oficial.
export async function formatSource(org) {
  if (!org?.templateId) return org || {}
  const snap = await getDoc(templateDoc(org.templateId))
  if (!snap.exists()) throw new Error('No se encontró la plantilla oficial de la organización')
  return snap.data()
}

// Anota en el batch que orgId deja la plantilla `before` y usa `after` (las reglas lo exigen).
export function trackTemplateUse(batch, orgId, before, after) {
  if (before) batch.set(templateUsageDoc(before), { orgIds: arrayRemove(orgId) }, { merge: true })
  if (after) batch.set(templateUsageDoc(after), { orgIds: arrayUnion(orgId) }, { merge: true })
}

// Sin conexión y sin el logo guardado no se genera un PDF con otro logo: se pide reintentar.
export async function pdfBranding(source) {
  const branding = await loadOrgBranding(source)
  if (source?.logoUrl && !branding.logo && navigator.onLine === false) {
    throw new Error('El logo oficial no está en este dispositivo. Genera el PDF cuando vuelva la conexión.')
  }
  return branding
}

// Encabezado del PDF de un informe: su copia guardada; los anteriores usan los datos actuales.
export const reportBranding = async (report, org) => pdfBranding(report.printed ?? await formatSource(org))
