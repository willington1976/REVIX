// setOrganizationActive / deleteOrganization (functions/organizations.js) contra los emuladores,
// y reglas de platformAudit. Se ejecuta con: npm run test:rules
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { createEnv, seed, U, PROJECT_ID } from './setup.js'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIREBASE_STORAGE_EMULATOR_HOST = '127.0.0.1:9199'
const { setOrganizationActiveCore, deleteOrganizationCore, loginBlockReasonCore } = await import('../../functions/organizations.js')
const { setUserDisabledCore, createUserCore } = await import('../../functions/users.js')

let env, app, auth, db, bucket
const call = (core, uid, data) => core({ db, fv: FieldValue, auth, bucket, caller: uid ? { uid } : undefined, data })
const rejects = (p, code) => expect(p).rejects.toMatchObject({ code })
const setActive = (active, orgId = 'orgA', uid = U.sa) => call(setOrganizationActiveCore, uid, { orgId, active })
const remove = (data, uid = U.sa) => call(deleteOrganizationCore, uid, { orgId: 'orgA', ...data })
const confirm = (over = {}) => remove({ mode: 'confirm', confirmName: 'Org A', ...over })
const read = async (path) => (await db.doc(path).get()).data()
const disabled = async (uid) => (await auth.getUser(uid)).disabled
const audits = async () => (await db.collection('platformAudit').get()).docs.map(d => d.data())
const files = async (prefix) => (await bucket.getFiles({ prefix }))[0].map(f => f.name).sort()
const noReports = () => db.doc('organizations/orgA/reports/r1').delete()
const snapshot = async () => {
  const all = []
  const walk = async (cols) => {
    for (const col of cols) for (const ref of await col.listDocuments()) {
      all.push([ref.path, (await ref.get()).data()]); await walk(await ref.listCollections())
    }
  }
  await walk(await db.listCollections())
  return { docs: all.sort(([a], [b]) => a.localeCompare(b)), files: await files('') }
}

beforeAll(async () => {
  env = await createEnv()
  app = initializeApp({ projectId: PROJECT_ID, storageBucket: `${PROJECT_ID}.appspot.com` }, 'orgs-test')
  auth = getAuth(app); db = getFirestore(app); bucket = getStorage(app).bucket()
})
afterAll(async () => { await env.cleanup(); await deleteApp(app) })
beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  await bucket.deleteFiles()
  for (const u of (await auth.listUsers()).users) await auth.deleteUser(u.uid)
  for (const uid of [U.sa, U.adminA, U.inspA, U.inspBlocked, U.adminB, U.inspB]) {
    await auth.createUser({ uid, email: `${uid}@x.com`.toLowerCase(), password: 'clave-larga-123', disabled: uid === U.inspBlocked })
  }
})

describe('setOrganizationActive', () => {
  it('desactivar deshabilita solo las cuentas de esa organización y no borra nada', async () => {
    expect((await setActive(false)).users).toBe(2)
    expect(await read('organizations/orgA')).toMatchObject({ active: false, deactivatedBy: U.sa, name: 'Org A' })
    expect((await read('organizations/orgA')).deactivatedAt).toBeTruthy()
    for (const uid of [U.adminA, U.inspA]) expect(await disabled(uid)).toBe(true)
    for (const uid of [U.sa, U.adminB, U.inspB]) expect(await disabled(uid)).toBe(false)
    expect((await read(`users/${U.inspA}`)).active).toBe(false)
    expect((await read('organizations/orgA/reports/r1'))).toBeTruthy()
    expect((await audits())[0]).toMatchObject({ action: 'deactivateOrganization', orgId: 'orgA', orgName: 'Org A', by: U.sa, byName: 'SA', counts: { users: 2 } })
  })
  it('reactivar no habilita a quien ya estaba desactivado individualmente', async () => {
    await setActive(false); await setActive(true)
    expect(await read('organizations/orgA')).toMatchObject({ active: true })
    expect((await read('organizations/orgA')).deactivatedAt).toBeUndefined()
    for (const uid of [U.adminA, U.inspA]) expect(await disabled(uid)).toBe(false)
    expect(await disabled(U.inspBlocked)).toBe(true)
    expect((await read(`users/${U.inspBlocked}`)).active).toBe(false)
    expect((await audits()).map(a => a.action).sort()).toEqual(['deactivateOrganization', 'reactivateOrganization'])
  })
  it('un usuario desactivado uno a uno mientras la organización está desactivada sigue así', async () => {
    await setActive(false)
    await call(setUserDisabledCore, U.sa, { uid: U.inspA, disabled: true })
    await setActive(true)
    expect(await disabled(U.inspA)).toBe(true)
    expect(await disabled(U.adminA)).toBe(false)
  })
  it('admin, inspector y sin sesión no pueden', async () => {
    for (const uid of [U.adminA, U.inspA]) await rejects(setActive(false, 'orgA', uid), 'permission-denied')
    await rejects(setActive(false, 'orgA', null), 'unauthenticated')
    expect(await disabled(U.inspA)).toBe(false)
  })
  it('no desactiva la organización de un superadmin ni acepta un id con "/"', async () => {
    await db.doc('organizations/plataforma').set({ name: 'REVIX', active: true })
    await db.doc('users/sa2').set({ name: 'Otro SA', role: 'superadmin', orgId: 'plataforma' })
    await rejects(setActive(false, 'plataforma'), 'failed-precondition')
    await db.doc(`users/${U.sa}`).update({ orgId: 'orgB' })
    await rejects(setActive(false, 'orgB'), 'failed-precondition')
    await rejects(setActive(false, 'orgA/sites'), 'invalid-argument')
  })
  it('no se crean usuarios en una organización desactivada', async () => {
    await setActive(false)
    await rejects(call(createUserCore, U.sa, { name: 'Nuevo', email: 'n@x.com', password: 'clave-larga-123', role: 'admin', orgId: 'orgA' }), 'failed-precondition')
  })
  it('el motivo del bloqueo solo dice "org" para cuentas de una organización desactivada', async () => {
    const why = (email) => call(loginBlockReasonCore, null, { email })
    expect(await why('inspblocked@x.com')).toEqual({ reason: null })
    await setActive(false)
    expect(await why('inspa@x.com')).toEqual({ reason: 'org' })
    for (const email of ['inspb@x.com', 'nadie@x.com', '']) expect(await why(email)).toEqual({ reason: null })
  })
})

describe('deleteOrganization', () => {
  beforeEach(async () => {
    const org = 'organizations/orgA'
    await db.doc(`${org}`).update({ templateId: 't1' })
    await db.doc('formatTemplates/t1').set({ name: 'oficial' })
    await db.doc('templateUsage/t1').set({ orgIds: ['orgA', 'orgB'] })
    await db.doc(`${org}/extinguishers/e2`).set({ deleted: true })
    await db.doc(`${org}/extinguishers/e1/changes/c1`).set({ action: 'create' })
    await db.doc(`${org}/extinguishers/gone/changes/c1`).set({ action: 'delete' }) // historial de un eliminado definitivo
    await db.doc(`${org}/purgedExtinguishers/gone`).set({ serial: 'G' })
    await db.doc(`${org}/imports/i1`).set({ count: 1 })
    await db.doc(`${org}/drafts/${U.inspA}`).set({ inspected: [] })
    for (const name of [`${org}/extinguishers/e1_context`, `${org}/branding/logo-1.png`, 'organizations/orgB/branding/logo-1.png', 'formatTemplates/t1/logo-1.png']) {
      await bucket.file(name).save('x')
    }
  })

  it('summary cuenta y no escribe nada', async () => {
    const before = await snapshot()
    expect(await remove({})).toEqual({ orgId: 'orgA', name: 'Org A', counts: {
      sites: 1, extinguishers: 1, deleted: 1, purged: 1, reports: 1, users: 3, imports: 1, drafts: 1, files: 2 } })
    expect(await snapshot()).toEqual(before)
  })
  it('nombre incorrecto, con informes, otros roles y organización protegida: rechazado sin cambios', async () => {
    const before = await snapshot()
    await rejects(confirm(), 'failed-precondition')
    await expect(confirm()).rejects.toMatchObject({ message: 'Esta organización tiene 1 informe emitido. Desactívala en lugar de eliminarla' })
    for (const confirmName of ['org a', '', undefined]) await rejects(confirm({ confirmName }), 'invalid-argument')
    for (const uid of [U.adminA, U.inspA]) await rejects(remove({ mode: 'summary' }, uid), 'permission-denied')
    await rejects(remove({}, null), 'unauthenticated')
    expect(await snapshot()).toEqual(before)
    await noReports()
    await db.doc(`users/${U.sa}`).update({ orgId: 'orgA' })
    await rejects(confirm(), 'failed-precondition')
    expect((await read('organizations/orgA')).status).toBeUndefined()
  })
  it('sin informes borra usuarios, contenido y archivos, deja el registro y no toca lo demás', async () => {
    await noReports()
    const others = async () => (await snapshot()).docs.filter(([p]) => /orgB|orgOff|formatTemplates|users\/(adminB|inspB|sa)$/.test(p))
    const before = await others()
    expect(await confirm()).toEqual({ orgId: 'orgA', deleted: true })
    const left = await snapshot()
    expect(left.docs.filter(([p]) => p.startsWith('organizations/orgA'))).toEqual([])
    for (const uid of [U.adminA, U.inspA, U.inspBlocked]) {
      expect(await read(`users/${uid}`)).toBeUndefined()
      await expect(auth.getUser(uid)).rejects.toMatchObject({ code: 'auth/user-not-found' })
    }
    expect(left.files).toEqual(['formatTemplates/t1/logo-1.png', 'organizations/orgB/branding/logo-1.png'])
    expect(await others()).toEqual(before)
    expect((await read('templateUsage/t1')).orgIds).toEqual(['orgB'])
    const [record] = await audits()
    expect(record).toMatchObject({ action: 'deleteOrganization', orgId: 'orgA', orgName: 'Org A', by: U.sa, byName: 'SA', counts: { users: 3, files: 2, reports: 0 } })
    expect(record.at && record.completedAt).toBeTruthy()
    // Repetirla no falla ni duplica el registro.
    expect(await confirm()).toEqual({ orgId: 'orgA', deleted: true })
    expect(await audits()).toHaveLength(1)
    await rejects(remove({ orgId: 'nunca', mode: 'confirm', confirmName: 'x' }), 'not-found')
  })
  it('si falla a mitad, repetirla termina lo pendiente', async () => {
    await noReports()
    const broken = { ...bucket, getFiles: (o) => bucket.getFiles(o), deleteFiles: async () => { throw new Error('corte') } }
    await expect(deleteOrganizationCore({ db, fv: FieldValue, auth, bucket: broken, caller: { uid: U.sa }, data: { orgId: 'orgA', mode: 'confirm', confirmName: 'Org A' } }))
      .rejects.toThrow('corte')
    expect(await read('organizations/orgA')).toMatchObject({ status: 'deleting', active: false })
    await rejects(setActive(true), 'failed-precondition')
    await confirm()
    expect(await read('organizations/orgA')).toBeUndefined()
    expect(await files('organizations/orgA/')).toEqual([])
    expect(await audits()).toHaveLength(1)
  })
})

describe('reglas: platformAudit', () => {
  it('la lee el superadmin; nadie la escribe desde el cliente', async () => {
    await db.doc('platformAudit/a1').set({ action: 'deleteOrganization' })
    const as = (uid) => doc(env.authenticatedContext(uid).firestore(), 'platformAudit/a1')
    await assertSucceeds(getDoc(as(U.sa)))
    for (const uid of [U.adminA, U.inspA, U.saOff]) await assertFails(getDoc(as(uid)))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'platformAudit/a1')))
    for (const uid of [U.sa, U.adminA]) {
      await assertFails(setDoc(as(uid), { action: 'x' }))
      await assertFails(deleteDoc(as(uid)))
    }
  })
})
