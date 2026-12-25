// Utilidades compartidas por las pruebas de reglas (Firestore + Storage).
// Se ejecutan con el emulador: npm run test:rules
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, setDoc } from 'firebase/firestore'

// Debe coincidir con --project de `npm run test:rules`: Storage lee Firestore (firestore.get)
// del proyecto del emulador, así que las pruebas deben usar ese mismo projectId.
export const PROJECT_ID = 'demo-revix-rules'

export async function createEnv() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  })
}

// uid de cada usuario de prueba
export const U = {
  sa: 'sa',                 // superadmin (sin orgId)
  adminA: 'adminA', inspA: 'inspA',
  adminB: 'adminB', inspB: 'inspB',
  adminOff: 'adminOff', inspOff: 'inspOff',   // organización inactiva
  inspBlocked: 'inspBlocked',                 // usuario desactivado en orgA
  saOff: 'saOff',                             // superadmin desactivado
  legacy: 'legacy',                           // aún sin migrar: solo airportCode
}

// Datos base: 3 organizaciones (A, B y una inactiva), usuarios de cada rol y un aeropuerto legado.
export async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const put = (path, data) => setDoc(doc(db, path), data)
    await Promise.all([
      put(`users/${U.sa}`, { name: 'SA', role: 'superadmin' }),
      put(`users/${U.adminA}`, { name: 'Admin A', role: 'admin', orgId: 'orgA' }),
      put(`users/${U.inspA}`, { name: 'Insp A', role: 'inspector', orgId: 'orgA' }),
      put(`users/${U.adminB}`, { name: 'Admin B', role: 'admin', orgId: 'orgB' }),
      put(`users/${U.inspB}`, { name: 'Insp B', role: 'inspector', orgId: 'orgB' }),
      put(`users/${U.adminOff}`, { name: 'Admin Off', role: 'admin', orgId: 'orgOff' }),
      put(`users/${U.inspOff}`, { name: 'Insp Off', role: 'inspector', orgId: 'orgOff' }),
      put(`users/${U.inspBlocked}`, { name: 'Bloqueado', role: 'inspector', orgId: 'orgA', active: false }),
      put(`users/${U.saOff}`, { name: 'SA Off', role: 'superadmin', active: false }),
      put(`users/${U.legacy}`, { name: 'Legado', role: 'inspector', airportCode: 'EYP' }),
      put('organizations/orgA', { name: 'Org A', nit: '1', sector: 'Empresa', active: true }),
      put('organizations/orgB', { name: 'Org B', nit: '2', sector: 'Colegio', active: true }),
      put('organizations/orgOff', { name: 'Org Off', nit: '3', sector: 'Empresa', active: false }),
      ...['orgA', 'orgB', 'orgOff'].flatMap((o) => [
        put(`organizations/${o}/sites/principal`, { name: 'Principal', active: true, zones: [] }),
        put(`organizations/${o}/extinguishers/e1`, { serial: 'E1', siteId: 'principal' }),
        put(`organizations/${o}/reports/r1`, { date: '2026-01-01', siteId: 'principal' }),
      ]),
      put('airports/EYP/extinguishers/x1', { serial: 'X1' }),
    ])
  })
}
