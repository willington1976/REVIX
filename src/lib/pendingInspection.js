// La inspección sin terminar del dispositivo, descartando la que ya salió como informe.
// La copia se conserva hasta que el servidor confirma (si lo rechaza, no se pierde nada), pero un
// informe en cola ya está en la caché de Firestore: ofrecer retomarlo lo duplicaría.
import { doc, getDoc } from 'firebase/firestore'
import { reportsCol } from './paths'
import { loadInspection, clearInspection } from './inspectionStore'

export async function loadPending(orgId, uid) {
  const saved = await loadInspection(orgId, uid)
  if (!saved?.reportId) return saved
  try {
    const report = await getDoc(doc(reportsCol(orgId), saved.reportId))
    if (report.exists()) {
      if (!report.metadata.hasPendingWrites) await clearInspection(orgId, uid)
      return null
    }
  } catch { /* no está ni en la caché: nunca se escribió o el servidor lo rechazó */ }
  return saved
}
