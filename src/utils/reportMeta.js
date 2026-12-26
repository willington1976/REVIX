// Compatibilidad con informes anteriores a la migración multiempresa
// (guardaban airportCode / airportName en lugar de orgId / orgName).
export const reportOrgId = (r) => r.orgId ?? r.airportCode ?? ''
export const reportOrgName = (r) => r.airportName ?? r.orgName ?? reportOrgId(r)

// Nombre del PDF descargado: con el nombre de la organización, nunca con su id interno.
export function reportTitle(r) {
  const name = [r.airportName, r.orgName].find(n => n && n !== reportOrgId(r))
  return { file: `REVIX_Inspeccion${name ? '_' + name.replace(/[\\/:*?"<>|]+/g, '-') : ''}_${r.date}.pdf`, title: `Inspección REVIX${name ? ' ' + name : ''} ${r.date}` }
}
