import { reportBranding } from './templates'
import { reportTitle } from '../utils/reportMeta'

const CHECKS = ['pressure', 'pasador', 'seal', 'paint', 'handle', 'hose', 'nozzle', 'cylinder', 'signage']

// Genera el PDF de un informe emitido y lo comparte o lo descarga (Informes y Hoy de escritorio).
export async function openReport(r, org) {
  const items = (r.items || []).map(item => ({
    ...item,
    checks: item.checks ? Object.fromEntries(CHECKS.map(k => [k, item.checks[k] === true])) : {},
  }))
  // jsPDF y las fuentes del PDF se descargan solo ahora, al generar el informe
  const { generateInspectionPDF } = await import('../utils/generatePDF')
  const pdf = generateInspectionPDF(r, items, r.omitidos || [], await reportBranding(r, org))
  const { file: fileName, title } = reportTitle(r)
  const file = new File([pdf.output('blob')], fileName, { type: 'application/pdf' })
  if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title })
  else pdf.save(fileName)
}
