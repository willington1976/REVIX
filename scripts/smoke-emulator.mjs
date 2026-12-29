#!/usr/bin/env node
// Prueba de humo en el EMULADOR: inicia sesión con las cuentas de prueba (SDK de cliente real) y
// comprueba, con las reglas de seguridad nuevas, que los datos YA MIGRADOS se leen y se protegen bien.
// Requisitos: npm run emu · npm run emu:seed · npm run emu:migrate -- --apply
import { requireEmulator } from './emu-env.mjs'
import { TEST_PASSWORD } from './seed-emulator.mjs'

requireEmulator('smoke-emulator')

const { initializeApp } = await import('firebase/app')
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = await import('firebase/auth')
const fs = await import('firebase/firestore')
const { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, serverTimestamp } = fs
const { writeExtinguisher } = await import('../src/lib/extinguisherWrite.js')

fs.setLogLevel('silent') // las denegaciones esperadas no deben llenar la consola

const RUN = Date.now()
let failures = 0
const ok = (cond, text) => { console.log(`  ${cond ? '✓' : '✗'} ${text}`); if (!cond) failures++ }
const allowed = async (p) => { try { await p; return true } catch { return false } }

async function session(email, name) {
  const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-revix', appId: 'x' }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = fs.initializeFirestore(app, { experimentalForceLongPolling: true })
  fs.connectFirestoreEmulator(db, '127.0.0.1', 8080)
  await signInWithEmailAndPassword(auth, email, TEST_PASSWORD)
  return { db, uid: auth.currentUser.uid }
}

console.log('\nPrueba de humo (emulador, reglas nuevas, datos migrados)')

console.log('\nadmin@eyp.test')
{
  const { db, uid } = await session('admin@eyp.test', 'admin')
  const me = (await getDoc(doc(db, 'users', uid))).data()
  ok(me.role === 'admin' && me.orgId === 'EYP', `perfil: role=${me.role}, orgId=${me.orgId}`)
  const org = (await getDoc(doc(db, 'organizations/EYP'))).data()
  ok(org?.name === 'El Yopal', `lee organizations/EYP ("${org?.name}")`)
  ok((await getDocs(collection(db, 'organizations/EYP/sites'))).size === 1, 'lee sites (1)')
  ok((await getDocs(collection(db, 'organizations/EYP/extinguishers'))).size === 6, 'lee 6 extintores')
  ok((await getDocs(collection(db, 'organizations/EYP/reports'))).size >= 2, 'lee los informes (≥ 2)')
  ok(await allowed(updateDoc(doc(db, 'organizations/EYP'), { city: 'Yopal' })), 'edita la ciudad de su organización')
  ok(!(await allowed(updateDoc(doc(db, 'organizations/EYP'), { sector: 'Colegio' }))), 'NO puede cambiar el sector')
  ok(await allowed(writeExtinguisher(doc(db, 'organizations/EYP/extinguishers/ext-smoke'), 'create', {}, { serial: 'SMOKE', siteId: 'principal', createdAt: serverTimestamp() }, { uid })), 'crea un extintor con su registro')
  ok(await allowed(deleteDoc(doc(db, 'organizations/EYP/extinguishers/ext-smoke'))), 'borra un extintor')
  ok(await allowed(updateDoc(doc(db, 'organizations/EYP/sites/principal'), { zones: ['Terminal Nacional', 'Hangares'] })), 'edita las zonas de la sede')
  await updateDoc(doc(db, 'organizations/EYP/sites/principal'), {
    zones: ['Terminal Nacional', 'Terminal Internacional', 'Sala de Pasajeros', 'Pasillos', 'Servicios Médicos', 'Torre de Control', 'Área de Rampa', 'Hangares', 'Bomberos/BAE'],
  })
  ok(!(await allowed(getDoc(doc(db, 'organizations/otra/extinguishers/x')))), 'NO lee otra organización')
  ok(!(await allowed(setDoc(doc(db, 'airports/EYP/extinguishers/nuevo'), { serial: 'N' }))), 'NO escribe en airports/ (solo lectura)')
}

console.log('\ninspector@eyp.test')
{
  const { db, uid } = await session('inspector@eyp.test', 'insp')
  ok((await getDocs(collection(db, 'organizations/EYP/extinguishers'))).size === 6, 'lee 6 extintores')
  ok(await allowed(setDoc(doc(db, `organizations/EYP/reports/rep-smoke-${RUN}`), { date: '2026-01-01', siteId: 'principal', inspectorUid: uid })), 'crea un informe')
  ok(!(await allowed(updateDoc(doc(db, `organizations/EYP/reports/rep-smoke-${RUN}`), { totalOk: 9 }))), 'NO edita un informe')
  ok(!(await allowed(deleteDoc(doc(db, `organizations/EYP/reports/rep-smoke-${RUN}`)))), 'NO borra un informe')
  ok(!(await allowed(deleteDoc(doc(db, 'organizations/EYP/extinguishers/ext-pqs')))), 'NO borra un extintor')
  ok(!(await allowed(setDoc(doc(db, 'organizations/EYP/sites/nueva'), { name: 'N' }))), 'NO crea sedes')
  ok(!(await allowed(updateDoc(doc(db, 'users', uid), { role: 'admin' }))), 'NO se sube el rol a sí mismo')
  ok(await allowed(setDoc(doc(db, 'organizations/EYP/drafts/' + uid), { inspected: [] })), 'guarda el borrador')
}

console.log('\nsuperadmin@revix.test')
{
  const { db } = await session('superadmin@revix.test', 'sa')
  const orgs = await getDocs(collection(db, 'organizations'))
  ok(orgs.size >= 1, `lista organizaciones (${orgs.size})`)
  ok(await allowed(setDoc(doc(db, 'organizations/smoke-org'), { name: 'Smoke', nit: '1', sector: 'Empresa', active: true })), 'crea una organización')
  ok(await allowed(deleteDoc(doc(db, 'organizations/smoke-org'))), 'la elimina')
}

console.log(failures ? `\n✗ ${failures} comprobaciones fallaron\n` : '\n✓ Todo correcto\n')
process.exit(failures ? 1 : 0)
