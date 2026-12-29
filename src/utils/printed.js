import { titleName } from './signers'

// Copia de todo lo que se imprime en el PDF, guardada en el informe al emitirlo: así no cambia
// aunque después cambien la plantilla, la organización o quién la lidera.
// source: la plantilla oficial de la organización o, sin plantilla, la propia organización.
export function printedData({ source, org, orgName, siteName, inspector, second, officer }) {
  return {
    rev: 2, // casillas del agente según el catálogo (ver tipoBucket)
    formCode: source?.formCode || '', formVersion: source?.formVersion || '',
    formApprovalDate: source?.formApprovalDate || '', signatureLabels: source?.signatureLabels || {},
    logoUrl: source?.logoUrl || '', templateId: org?.templateId || '',
    orgName: orgName || '', icaoCode: org?.icaoCode || '', siteName: siteName || '',
    signers: {
      inspector: titleName(inspector), second: titleName(second),
      officer: titleName(officer), leader: titleName(org?.stationLeader),
    },
  }
}
