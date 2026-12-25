// Lógica de las funciones createOrgUser / setOrgUserDisabled / deleteOrgUser (functions/users.js)
// contra los emuladores de Firestore y Auth, con el Admin SDK. Se ejecuta con: npm run test:rules
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createEnv, seed, U, PROJECT_ID } from './setup.js'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
const { createUserCore, setUserDisabledCore, deleteUserCore } = await import('../../functions/users.js')

let env, app, auth, db
const call = (core, uid, data) => core({ db, auth, caller: uid ? { uid } : undefined, data })
const rejects = (p, code) => expect(p).rejects.toMatchObject({ code })
const newUser = (over = {}) => ({ name: 'Nuevo Usuario', email: `n${Math.random().toString(36).slice(2)}@empresa.com`, password: 'clave-larga-123', role: 'inspector', orgId: 'orgA', ...over })

beforeAll(async () => { env = await createEnv(); app = initializeApp({ projectId: PROJECT_ID }, 'users-test'); auth = getAuth(app); db = getFirestore(app) })
afterAll(async () => { await env.cleanup(); await deleteApp(app) })
beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  for (const u of (await auth.listUsers()).users) await auth.deleteUser(u.uid)
  for (const uid of [U.inspA, U.inspB, U.adminB, U.sa]) await auth.createUser({ uid, email: `${uid}@x.com`, password: 'clave-larga-123' })
})

describe('createOrgUser', () => {
  it('el admin crea un inspector en SU empresa: cuenta de Auth + perfil', async () => {
    const { uid } = await call(createUserCore, U.adminA, newUser())
    expect((await auth.getUser(uid)).disabled).toBe(false)
    expect((await db.collection('users').doc(uid).get()).data()).toMatchObject({ role: 'inspector', orgId: 'orgA', active: true })
  })
  it('el admin de la empresa A NO crea usuarios en la empresa B', async () => {
    await rejects(call(createUserCore, U.adminA, newUser({ orgId: 'orgB' })), 'permission-denied')
  })
  it('un inspector NO crea usuarios', async () => {
    await rejects(call(createUserCore, U.inspA, newUser()), 'permission-denied')
  })
  it('sin sesión se rechaza', async () => {
    await rejects(call(createUserCore, null, newUser()), 'unauthenticated')
  })
  it('una cuenta de admin desactivada no crea usuarios', async () => {
    await db.collection('users').doc(U.adminA).update({ active: false })
    await rejects(call(createUserCore, U.adminA, newUser()), 'permission-denied')
  })
  it('la contraseña corta (< 10) se rechaza y no se crea nada', async () => {
    const data = newUser({ password: '123456789' })
    await rejects(call(createUserCore, U.adminA, data), 'invalid-argument')
    await expect(auth.getUserByEmail(data.email)).rejects.toMatchObject({ code: 'auth/user-not-found' })
  })
  it('el correo inválido se rechaza', async () => {
    await rejects(call(createUserCore, U.adminA, newUser({ email: 'no-es-correo' })), 'invalid-argument')
  })
  it('el admin NO crea superadmin; el superadmin sí, en cualquier empresa', async () => {
    await rejects(call(createUserCore, U.adminA, newUser({ role: 'superadmin', orgId: undefined })), 'permission-denied')
    await call(createUserCore, U.sa, newUser({ role: 'superadmin', orgId: undefined }))
    await call(createUserCore, U.sa, newUser({ role: 'admin', orgId: 'orgB' }))
  })
  it('correo repetido -> already-exists', async () => {
    const d = newUser()
    await call(createUserCore, U.adminA, d)
    await rejects(call(createUserCore, U.adminA, { ...d }), 'already-exists')
  })
  it('un admin de una empresa inactiva no crea usuarios', async () => {
    await rejects(call(createUserCore, U.adminOff, newUser({ orgId: 'orgOff' })), 'permission-denied')
  })
})

describe('setOrgUserDisabled / deleteOrgUser', () => {
  it('el admin desactiva y reactiva a un inspector de su empresa (Auth y perfil)', async () => {
    await call(setUserDisabledCore, U.adminA, { uid: U.inspA, disabled: true })
    expect((await auth.getUser(U.inspA)).disabled).toBe(true)
    expect((await db.collection('users').doc(U.inspA).get()).data().active).toBe(false)
    await call(setUserDisabledCore, U.adminA, { uid: U.inspA, disabled: false })
    expect((await auth.getUser(U.inspA)).disabled).toBe(false)
  })
  it('el admin de A no toca usuarios de B; un inspector no toca a nadie; nadie sobre sí mismo', async () => {
    await rejects(call(setUserDisabledCore, U.adminA, { uid: U.inspB, disabled: true }), 'permission-denied')
    await rejects(call(deleteUserCore, U.adminA, { uid: U.inspB }), 'permission-denied')
    await rejects(call(setUserDisabledCore, U.inspA, { uid: U.adminA, disabled: true }), 'permission-denied')
    await rejects(call(deleteUserCore, U.adminA, { uid: U.adminA }), 'failed-precondition')
  })
  it('el admin NO modifica ni elimina a un superadmin', async () => {
    await rejects(call(setUserDisabledCore, U.adminA, { uid: U.sa, disabled: true }), 'permission-denied')
    await rejects(call(deleteUserCore, U.adminA, { uid: U.sa }), 'permission-denied')
  })
  it('eliminar borra también la cuenta de Auth (sin huérfanas) y el perfil', async () => {
    await call(deleteUserCore, U.adminA, { uid: U.inspA })
    await expect(auth.getUser(U.inspA)).rejects.toMatchObject({ code: 'auth/user-not-found' })
    expect((await db.collection('users').doc(U.inspA).get()).exists).toBe(false)
  })
  it('el superadmin opera en cualquier empresa', async () => {
    await call(deleteUserCore, U.sa, { uid: U.inspB })
    expect((await db.collection('users').doc(U.inspB).get()).exists).toBe(false)
  })
})

it('index.js exporta las tres funciones y usa v2', () => {
  const src = readFileSync('functions/index.js', 'utf8')
  for (const n of ['createOrgUser', 'setOrgUserDisabled', 'deleteOrgUser']) expect(src).toContain(`export const ${n} = onCall(`)
  expect(src).toContain("firebase-functions/v2/https")
})
