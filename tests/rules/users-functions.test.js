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
const { createUserCore, setUserDisabledCore, deleteUserCore, listSignersCore } = await import('../../functions/users.js')

let env, app, auth, db
const call = (core, uid, data) => core({ db, auth, caller: uid ? { uid } : undefined, data })
const rejects = (p, code) => expect(p).rejects.toMatchObject({ code })
const newUser = (over = {}) => ({ name: 'Nuevo Usuario', email: `n${Math.random().toString(36).slice(2)}@empresa.com`, password: 'clave-larga-123', role: 'inspector', orgId: 'orgA', ...over })

beforeAll(async () => { env = await createEnv(); app = initializeApp({ projectId: PROJECT_ID }, 'users-test'); auth = getAuth(app); db = getFirestore(app) })
afterAll(async () => { await env.cleanup(); await deleteApp(app) })
beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  for (const u of (await auth.listUsers()).users) await auth.deleteUser(u.uid)
  await db.collection('users').doc('adminA2').set({ name: 'Admin A2', role: 'admin', orgId: 'orgA' })
  for (const uid of [U.adminA, 'adminA2', U.inspA, U.inspB, U.adminB, U.sa]) await auth.createUser({ uid, email: `${uid}@x.com`, password: 'clave-larga-123' })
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
  it('correo con perfil -> already-exists y no se toca la cuenta', async () => {
    const d = newUser()
    const { uid } = await call(createUserCore, U.adminA, d)
    const before = (await auth.getUser(uid)).passwordHash
    await expect(call(createUserCore, U.adminA, { ...d, password: 'otra-clave-123' })).rejects.toMatchObject({
      code: 'already-exists', message: 'Ese correo ya pertenece a un usuario de REVIX',
    })
    expect((await auth.getUser(uid)).passwordHash).toBe(before)
  })
  it('correo huérfano (en Auth, sin perfil) -> reutiliza la cuenta, la activa y crea el perfil', async () => {
    const d = newUser()
    const old = await auth.createUser({ email: d.email, password: 'clave-vieja-123', disabled: true })
    const { uid } = await call(createUserCore, U.adminA, d)
    expect(uid).toBe(old.uid)
    const rec = await auth.getUser(uid)
    expect(rec).toMatchObject({ disabled: false, displayName: d.name })
    const login = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: d.email, password: d.password }),
    })
    expect(login.status).toBe(200)
    expect((await db.collection('users').doc(uid).get()).data()).toMatchObject({ orgId: 'orgA', role: 'inspector', active: true })
  })
  it('el huérfano no salta los permisos: el admin de A no lo reclama para B', async () => {
    const d = newUser({ orgId: 'orgB' })
    await auth.createUser({ email: d.email, password: 'clave-vieja-123', disabled: true })
    await rejects(call(createUserCore, U.adminA, d), 'permission-denied')
    expect((await auth.getUserByEmail(d.email)).disabled).toBe(true)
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
  it('el admin NO desactiva ni elimina a otro admin, y la cuenta queda intacta', async () => {
    const error = { code: 'permission-denied', message: 'Solo puedes desactivar o eliminar inspectores de tu organización' }
    await expect(call(setUserDisabledCore, U.adminA, { uid: 'adminA2', disabled: true })).rejects.toMatchObject(error)
    await expect(call(deleteUserCore, U.adminA, { uid: 'adminA2' })).rejects.toMatchObject(error)
    expect((await auth.getUser('adminA2')).disabled).toBe(false)
    expect((await db.collection('users').doc('adminA2').get()).exists).toBe(true)
  })
  it('nadie se desactiva a sí mismo; el inspector no elimina a nadie', async () => {
    for (const uid of [U.adminA, U.sa]) {
      await rejects(call(setUserDisabledCore, uid, { uid, disabled: true }), 'failed-precondition')
      await rejects(call(deleteUserCore, uid, { uid }), 'failed-precondition')
    }
    await rejects(call(deleteUserCore, U.inspA, { uid: U.inspBlocked }), 'permission-denied')
  })
  it('el superadmin elimina a cualquiera (inspector o admin, de cualquier empresa)', async () => {
    for (const uid of [U.inspB, U.adminB, 'adminA2']) {
      await call(deleteUserCore, U.sa, { uid })
      expect((await db.collection('users').doc(uid).get()).exists).toBe(false)
    }
  })
})

it('index.js exporta las funciones y usa v2', () => {
  const src = readFileSync('functions/index.js', 'utf8')
  for (const n of ['createOrgUser', 'setOrgUserDisabled', 'deleteOrgUser', 'listOrgSigners']) expect(src).toContain(`export const ${n} = onCall(options, `)
  expect(src).toContain("firebase-functions/v2/https")
})

describe('listOrgSigners', () => {
  it('un inspector recibe solo uid y nombre de los activos de SU organización', async () => {
    const list = await call(listSignersCore, U.inspA, { orgId: 'orgA' })
    expect(list.map(u => u.uid).sort()).toEqual([U.adminA, 'adminA2', U.inspA].sort())   // inspBlocked no sale
    for (const u of list) expect(Object.keys(u).sort()).toEqual(['name', 'uid'])
  })
  it('no sirve para otra organización, ni sin sesión, ni desactivado', async () => {
    await rejects(call(listSignersCore, U.inspA, { orgId: 'orgB' }), 'permission-denied')
    await rejects(call(listSignersCore, U.inspBlocked, { orgId: 'orgA' }), 'permission-denied')
    await rejects(call(listSignersCore, null, { orgId: 'orgA' }), 'unauthenticated')
  })
})
