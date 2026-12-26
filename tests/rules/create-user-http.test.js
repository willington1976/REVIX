// createOrgUser por HTTP real contra el emulador de functions, como la llama la app (región us-central1).
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { PROJECT_ID } from './setup.js'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
const URL = `http://127.0.0.1:5001/${PROJECT_ID}/us-central1/createOrgUser`
const ADMIN = { uid: 'http-sa', email: 'http-sa@x.com', password: 'clave-larga-123' }

let app, auth, db, idToken
beforeAll(async () => {
  app = initializeApp({ projectId: PROJECT_ID }, 'http-test'); auth = getAuth(app); db = getFirestore(app)
  await auth.deleteUser(ADMIN.uid).catch(() => {})
  await auth.createUser(ADMIN)
  await db.doc(`users/${ADMIN.uid}`).set({ name: 'SA', role: 'superadmin' })
  await db.doc('organizations/orgHttp').set({ name: 'Org HTTP', active: true })
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN.email, password: ADMIN.password, returnSecureToken: true }),
  })
  idToken = (await res.json()).idToken
})
afterAll(() => deleteApp(app))

async function create(password) {
  const email = `n${password.length}-${Date.now()}@x.com`
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: { name: 'Inspector', email, password, role: 'inspector', orgId: 'orgHttp' } }),
  })
  return { email, status: res.status, body: await res.json() }
}

describe('createOrgUser por HTTP (emulador de functions)', () => {
  it('con 9 caracteres se rechaza y no queda cuenta', async () => {
    const r = await create('123456789')
    expect(r.status).toBe(400)
    expect(r.body.error).toMatchObject({ status: 'INVALID_ARGUMENT', message: 'La contraseña debe tener mínimo 10 caracteres' })
    await expect(auth.getUserByEmail(r.email)).rejects.toMatchObject({ code: 'auth/user-not-found' })
  }, 30_000)
  it('con 10 caracteres se crea la cuenta y el perfil', async () => {
    const r = await create('1234567890')
    expect(r.status).toBe(200)
    const { uid } = r.body.result
    expect((await auth.getUser(uid)).email).toBe(r.email)
    expect((await db.doc(`users/${uid}`).get()).data()).toMatchObject({ role: 'inspector', orgId: 'orgHttp', active: true })
  }, 30_000)
})
