// AUDITORÍA (rama auditoria/produccion): intentos de ataque contra las reglas, en el EMULADOR.
// No modifica la app. Cada intento imprime PERMITIDO o DENEGADO; la prueba siempre pasa:
// lo que importa es la tabla impresa. Ejecutar: npm run test:rules
import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest'
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, collectionGroup, query, where } from 'firebase/firestore'
import { ref, uploadBytes, getBytes } from 'firebase/storage'
import { createEnv, seed, U } from './setup.js'

let env
const fs = (uid) => env.authenticatedContext(uid).firestore()
const st = (uid) => env.authenticatedContext(uid).storage()
const rows = []
const probe = async (id, desc, p) => {
  let r; try { await p(); r = 'PERMITIDO' } catch { r = 'DENEGADO' }
  rows.push(`${id.padEnd(4)} ${r.padEnd(9)} ${desc}`)
}

beforeAll(async () => { env = await createEnv() })
beforeEach(async () => {
  await env.clearFirestore(); await env.clearStorage(); await seed(env)
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'airports/orgA/extinguishers/x1'), { serial: 'LEG' })
    await setDoc(doc(ctx.firestore(), 'organizations/orgA/drafts/current'), { inspectorName: 'Admin A', inspected: [1, 2, 3] })
    const s = ctx.storage()
    await uploadBytes(ref(s, 'inspections/EYP/old.jpg'), new Uint8Array(10), { contentType: 'image/jpeg' })
    await uploadBytes(ref(s, 'organizations/orgA/inspections/rep1_e1.jpg'), new Uint8Array(10), { contentType: 'image/jpeg' })
  })
})
afterAll(async () => {
  console.log('\n===== RESULTADOS DE ATAQUES (emulador) =====\n' + rows.join('\n') + '\n============================================')
  await env.cleanup()
})

describe('ataques', () => {
  it('intentos', async () => {
    // Aislamiento entre organizaciones / usuarios
    await probe('A1', 'inspA (orgA) lee extintores de orgB', () => getDoc(doc(fs(U.inspA), 'organizations/orgB/extinguishers/e1')))
    await probe('A2', 'inspA lista reports de TODAS las orgs con collectionGroup', () => getDocs(collectionGroup(fs(U.inspA), 'reports')))
    await probe('A3', 'inspA lista toda la colección users', () => getDocs(collection(fs(U.inspA), 'users')))
    await probe('A4', 'inspA consulta users where orgId==orgB', () => getDocs(query(collection(fs(U.inspA), 'users'), where('orgId', '==', 'orgB'))))
    await probe('A5', 'inspA lee airports/orgB (legado de otra org)', () => getDoc(doc(fs(U.inspA), 'airports/orgB/extinguishers/x1')))
    await probe('A6', 'adminA reescribe el perfil de adminB (otra org)', () => setDoc(doc(fs(U.adminA), `users/${U.adminB}`), { name: 'x', role: 'admin', orgId: 'orgA' }))
    await probe('A7', 'adminA reescribe el perfil del superadmin', () => setDoc(doc(fs(U.adminA), `users/${U.sa}`), { name: 'x', role: 'admin', orgId: 'orgA' }))
    await probe('A8', 'adminA se sube a superadmin (update propio)', () => updateDoc(doc(fs(U.adminA), `users/${U.adminA}`), { role: 'superadmin' }))
    await probe('A9', 'usuario sin perfil (cuenta autoregistrada) se crea perfil superadmin', () => setDoc(doc(fs('stranger'), 'users/stranger'), { name: 's', role: 'superadmin' }))
    await probe('A10', 'usuario sin perfil lee organizations/orgA', () => getDoc(doc(fs('stranger'), 'organizations/orgA')))
    // Integridad dentro de la misma organización
    await probe('B1', 'inspA crea informe con inspectorName de OTRA persona, fecha falsa y orgId distinto en el cuerpo',
      () => setDoc(doc(fs(U.inspA), 'organizations/orgA/reports/forjado'), { inspectorName: 'Admin A', inspectorUid: U.adminA, orgId: 'orgB', date: '2020-01-01', createdAt: '2020-01-01', items: [] }))
    await probe('B2', 'inspA pisa el borrador (drafts/current) de otro usuario', () => setDoc(doc(fs(U.inspA), 'organizations/orgA/drafts/current'), { inspectorName: 'Insp A', inspected: [] }))
    await probe('B3', 'inspA borra el borrador de otro usuario', () => deleteDoc(doc(fs(U.inspA), 'organizations/orgA/drafts/current')))
    await probe('B4', 'adminA modifica el contenido de un informe ya emitido', () => updateDoc(doc(fs(U.adminA), 'organizations/orgA/reports/r1'), { totalOk: 999 }))
    await probe('B5', 'adminA borra un informe emitido', () => deleteDoc(doc(fs(U.adminA), 'organizations/orgA/reports/r1')))
    await probe('B6', 'inspA cambia su propio name a "Admin A" (suplantar nombre en informes)', () => updateDoc(doc(fs(U.inspA), `users/${U.inspA}`), { name: 'Admin A' }))
    // Usuario desactivado
    await probe('C1', 'inspBlocked (active:false) lee organizations/orgA', () => getDoc(doc(fs(U.inspBlocked), 'organizations/orgA')))
    await probe('C2', 'inspBlocked (active:false) lee airports/orgA (ruta legada)', () => getDoc(doc(fs(U.inspBlocked), 'airports/orgA/extinguishers/x1')))
    // Storage
    await probe('S1', 'inspA sobrescribe una foto de inspección ya subida por otro', () => uploadBytes(ref(st(U.inspA), 'organizations/orgA/inspections/rep1_e1.jpg'), new Uint8Array(5), { contentType: 'image/jpeg' }))
    await probe('S2', 'inspB (OTRA org) lee foto legada inspections/EYP/old.jpg', () => getBytes(ref(st(U.inspB), 'inspections/EYP/old.jpg')))
    await probe('S3', 'cuenta sin perfil (autoregistrada) lee foto legada', () => getBytes(ref(st('stranger'), 'inspections/EYP/old.jpg')))
    await probe('S4', 'cuenta sin perfil lee foto de organizations/orgA', () => getBytes(ref(st('stranger'), 'organizations/orgA/inspections/rep1_e1.jpg')))
    await probe('S5', 'inspB (otra org) lee foto de organizations/orgA', () => getBytes(ref(st(U.inspB), 'organizations/orgA/inspections/rep1_e1.jpg')))
  }, 120000)
})
