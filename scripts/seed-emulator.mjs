#!/usr/bin/env node
// Datos de prueba en el EMULADOR, en el modelo VIEJO (airports/, users con airportCode, sin orgId).
// Sirve para ejecutar la migración REAL contra el emulador y validar el flujo completo.
// Aborta si FIRESTORE_EMULATOR_HOST no está definido (nunca toca producción).
//   npm run emu        (otra terminal, debe estar corriendo)
//   npm run emu:seed
import { pathToFileURL } from 'node:url'
import { requireEmulator, EMU_HOSTS } from './emu-env.mjs'

export const TEST_PASSWORD = 'Revix-test-2026' // contraseña de PRUEBA, no es real
export const USERS = [
  { uid: 'u-superadmin', email: 'superadmin@revix.test', name: 'Super Admin', role: 'superadmin' },
  { uid: 'u-admin-eyp', email: 'admin@eyp.test', name: 'Admin El Yopal', role: 'admin', airportCode: 'EYP', airportName: 'El Yopal' },
  { uid: 'u-insp-eyp', email: 'inspector@eyp.test', name: 'Inspector El Yopal', role: 'inspector', airportCode: 'EYP', airportName: 'El Yopal' },
]

const day = 24 * 3600 * 1000
const iso = (offsetDays) => new Date(Date.now() + offsetDays * day).toISOString().split('T')[0]
// fecha de última prueba hidrostática para que venza en `offsetDays` con un intervalo de `years`
const hydroLast = (years, offsetDays) => {
  const d = new Date(Date.now() + offsetDays * day)
  d.setUTCFullYear(d.getUTCFullYear() - years)
  return d.toISOString().split('T')[0]
}

const base = { capacityUnit: 'kg', airportCode: 'EYP', airportName: 'El Yopal', createdBy: 'Admin El Yopal', active: true }

// 6 extintores de distintos tipos, con fechas vencidas, por vencer y vigentes.
// (los antiguos no tienen hydroIntervalYears: el intervalo sale del tipo)
export const EXTINGUISHERS = [
  { id: 'ext-pqs', ...base, serial: 'EYP-001', placa: 'AERO-001', type: 'PQS (Polvo Químico Seco)', capacity: '10', zone: 'Terminal Nacional',
    exactLocation: 'Frente a puerta 3', expiryDate: iso(400), lastRecharge: iso(-300), lastHydroTest: hydroLast(12, 25), homolograma: 'vigente' },        // hidrostática crítica (12 años)
  { id: 'ext-co2', ...base, serial: 'EYP-002', placa: 'AERO-002', type: 'CO2', capacity: '5', zone: 'Torre de Control',
    exactLocation: 'Sala de equipos', expiryDate: iso(-10), lastRecharge: iso(-700), lastHydroTest: hydroLast(5, -3), homolograma: 'vigente' },              // agente y hidrostática vencidos
  { id: 'ext-agua', ...base, serial: 'EYP-003', placa: 'AERO-003', type: 'Agua', capacity: '9', capacityUnit: 'L', zone: 'Sala de Pasajeros',
    exactLocation: 'Columna central', expiryDate: iso(20), lastRecharge: iso(-340), lastHydroTest: hydroLast(5, 900), homolograma: 'vigente' },                 // agente crítico (20 días)
  { id: 'ext-halo', ...base, serial: 'EYP-004', placa: 'AERO-004', type: 'Halotron', capacity: '6', zone: 'Hangares',
    exactLocation: 'Entrada norte', expiryDate: iso(45), lastRecharge: iso(-300), lastHydroTest: hydroLast(5, -30), homolograma: 'sin_homolograma' },            // advertencia; hidrostática vigente (12 años aunque tenga 5)
  { id: 'ext-clased', ...base, serial: 'EYP-005', placa: 'AERO-005', type: 'Clase D', capacity: '20', zone: 'Bomberos/BAE',
    exactLocation: 'Bahía de camiones', expiryDate: iso(200), lastRecharge: iso(-100), lastHydroTest: hydroLast(12, 3000), homolograma: 'vigente' },              // vigente
  { id: 'ext-otro', ...base, serial: 'EYP-006', placa: 'AERO-006', type: 'Halón 1301', capacity: '4', zone: 'Bodega norte',                                      // tipo y zona libres ("Otro")
    exactLocation: 'Junto al tablero', expiryDate: iso(120), lastRecharge: iso(-200), lastHydroTest: hydroLast(5, 55), homolograma: 'vigente' },                // hidrostática en 55 días: advertencia (5 años por ser "Otro")
]

const check = (ok = true) => ({ pressure: ok, pasador: ok, seal: ok, paint: ok, handle: ok, hose: ok, nozzle: ok, cylinder: ok, signage: ok })
const item = (e, ok = true, novedad = '') => ({
  extinguisherId: e.id, serial: e.serial, placa: e.placa, zone: e.zone, exactLocation: e.exactLocation, type: e.type,
  capacity: `${e.capacity} ${e.capacityUnit}`, lastHydroTest: e.lastHydroTest, homolograma: e.homolograma,
  checks: ok ? check(true) : { ...check(true), signage: false }, novedad, photoUrl: null, result: ok ? 'ok' : 'novedad',
})

const ts = (offsetDays) => new Date(Date.now() + offsetDays * day)
export const REPORTS = [
  { id: 'rep-1', airportCode: 'EYP', airportName: 'El Yopal', date: iso(-60), startTime: '08:00', endTime: '09:10', inspectorName: 'Inspector El Yopal',
    inspectorUid: 'u-insp-eyp', items: EXTINGUISHERS.slice(0, 4).map(e => item(e)), omitidos: EXTINGUISHERS.slice(4).map(e => ({ serial: e.serial, zone: e.zone, exactLocation: e.exactLocation })),
    totalRegistered: 6, totalInspected: 4, totalOk: 4, totalNovedad: 0, totalOmitidos: 2, createdAt: ts(-60) },
  { id: 'rep-2', airportCode: 'EYP', airportName: 'El Yopal', date: iso(-5), startTime: '07:30', endTime: '08:50', inspectorName: 'Inspector El Yopal',
    inspectorUid: 'u-insp-eyp', items: EXTINGUISHERS.map((e, i) => item(e, i !== 2, i === 2 ? 'Señalización caída' : '')), omitidos: [],
    totalRegistered: 6, totalInspected: 6, totalOk: 5, totalNovedad: 1, totalOmitidos: 0, createdAt: ts(-5) },
]

export const DRAFT = {
  sessionDate: iso(0), startTime: '09:00', inspectorName: 'Inspector El Yopal', inspectorUid: 'u-insp-eyp',
  inspected: [item(EXTINGUISHERS[0])], savedAt: ts(0),
}

async function emulatorDelete(url) {
  const res = await fetch(url, { method: 'DELETE' })
  if (!res.ok) throw new Error(`No se pudo limpiar ${url}: HTTP ${res.status}`)
}

async function main() {
  const project = requireEmulator('seed-emulator')
  const { initializeApp } = await import('firebase-admin/app')
  const { getFirestore, Timestamp } = await import('firebase-admin/firestore')
  const { getAuth } = await import('firebase-admin/auth')

  // Empezar de cero (solo emulador): borra Firestore y Auth del proyecto de pruebas
  await emulatorDelete(`http://${EMU_HOSTS.firestore}/emulator/v1/projects/${project}/databases/(default)/documents`)
  await emulatorDelete(`http://${EMU_HOSTS.auth}/emulator/v1/projects/${project}/accounts`)

  initializeApp({ projectId: project })
  const db = getFirestore()
  const auth = getAuth()
  const fix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v instanceof Date ? Timestamp.fromDate(v) : v]))

  const airport = db.collection('airports').doc('EYP')
  for (const { id, ...e } of EXTINGUISHERS) await airport.collection('extinguishers').doc(id).set(fix({ ...e, createdAt: ts(-400) }))
  for (const { id, ...r } of REPORTS) await airport.collection('reports').doc(id).set(fix(r))
  await airport.collection('drafts').doc('current').set(fix(DRAFT))

  for (const { uid, email, ...profile } of USERS) {
    await auth.createUser({ uid, email, password: TEST_PASSWORD, displayName: profile.name })
    // fcmToken ficticio: permite ver a quién notificaría la función de alertas
    await db.collection('users').doc(uid).set({ email, ...profile, fcmToken: `fake-token-${uid}`, createdAt: new Date().toISOString() })
  }

  console.log(`\n✓ Emulador sembrado (proyecto ${project}) en el modelo VIEJO:`)
  console.log(`  airports/EYP: ${EXTINGUISHERS.length} extintores, ${REPORTS.length} informes, 1 borrador`)
  console.log('  usuarios (contraseña de prueba común):')
  USERS.forEach(u => console.log(`    ${u.role.padEnd(10)} ${u.email}${u.airportCode ? `  (airportCode=${u.airportCode})` : ''}`))
  console.log(`  contraseña: ${TEST_PASSWORD}\n`)
}

// Solo se ejecuta al llamarlo directamente (otros scripts importan sus datos de prueba)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => { console.error('\nError:', err.message); process.exit(1) })
}
