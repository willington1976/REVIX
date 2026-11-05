// Compatibilidad con informes anteriores a la migración multiempresa
// (guardaban airportCode / airportName en lugar de orgId / orgName).
export const reportOrgId = (r) => r.orgId ?? r.airportCode ?? ''
export const reportOrgName = (r) => r.airportName ?? r.orgName ?? reportOrgId(r)
