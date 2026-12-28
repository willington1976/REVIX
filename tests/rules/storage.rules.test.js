import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest'
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage'
import { doc, setDoc } from 'firebase/firestore'
import { createEnv, seed, U } from './setup.js'

let env
const store = (uid) => env.authenticatedContext(uid).storage()
const bytes = (n) => new Uint8Array(n)
const MB = 1024 * 1024
const up = (uid, path, size, contentType) => uploadBytes(ref(store(uid), path), bytes(size), { contentType })

beforeAll(async () => { env = await createEnv() })
beforeEach(async () => {
  await env.clearFirestore(); await env.clearStorage(); await seed(env)
  // archivos que ya existen: rutas antiguas, logo y una foto de la org A
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.storage()
    await uploadBytes(ref(s, 'inspections/EYP/old.jpg'), bytes(10), { contentType: 'image/jpeg' })
    await uploadBytes(ref(s, 'extinguishers/EYP/old_context'), bytes(10), { contentType: 'image/jpeg' })
    await uploadBytes(ref(s, 'organizations/orgA/branding/logo.png'), bytes(10), { contentType: 'image/png' })
    await uploadBytes(ref(s, 'organizations/orgA/extinguishers/e1_close'), bytes(10), { contentType: 'image/jpeg' })
  })
})
afterAll(async () => { await env.cleanup() })

describe('branding (logo)', () => {
  it('admin de la org sube un logo PNG/JPEG de hasta 1 MB', async () => {
    await assertSucceeds(up(U.adminA, 'organizations/orgA/branding/logo.png', 500 * 1024, 'image/png'))
    await assertSucceeds(up(U.adminA, 'organizations/orgA/branding/logo.jpg', MB, 'image/jpeg'))
  })
  it('logo de 2 MB rechazado', async () => {
    await assertFails(up(U.adminA, 'organizations/orgA/branding/logo.png', 2 * MB, 'image/png'))
  })
  it('solo PNG/JPEG: GIF, SVG y no-imágenes rechazados', async () => {
    await assertFails(up(U.adminA, 'organizations/orgA/branding/logo.gif', 1000, 'image/gif'))
    await assertFails(up(U.adminA, 'organizations/orgA/branding/logo.svg', 1000, 'image/svg+xml'))
    await assertFails(up(U.adminA, 'organizations/orgA/branding/logo.png', 1000, 'application/pdf'))
  })
  it('inspector NO sube ni borra branding', async () => {
    await assertFails(up(U.inspA, 'organizations/orgA/branding/logo.png', 1000, 'image/png'))
    await assertFails(deleteObject(ref(store(U.inspA), 'organizations/orgA/branding/logo.png')))
  })
  it('admin de otra org NO sube branding; el superadmin sí', async () => {
    await assertFails(up(U.adminB, 'organizations/orgA/branding/logo.png', 1000, 'image/png'))
    await assertSucceeds(up(U.sa, 'organizations/orgA/branding/logo.png', 1000, 'image/png'))
  })
  it('admin borra el logo anterior (otra extensión)', async () => {
    await assertSucceeds(deleteObject(ref(store(U.adminA), 'organizations/orgA/branding/logo.png')))
  })
  it('miembros leen el logo; otra org no', async () => {
    await assertSucceeds(getBytes(ref(store(U.inspA), 'organizations/orgA/branding/logo.png')))
    await assertFails(getBytes(ref(store(U.inspB), 'organizations/orgA/branding/logo.png')))
  })
})

describe('fotos de extintores e inspecciones', () => {
  it('miembros suben imágenes de hasta 5 MB', async () => {
    await assertSucceeds(up(U.inspA, 'organizations/orgA/inspections/1_E1', 4 * MB, 'image/jpeg'))
    await assertSucceeds(up(U.inspA, 'organizations/orgA/extinguishers/e2_context', MB, 'image/png'))
    await assertSucceeds(up(U.adminA, 'organizations/orgA/extinguishers/e2_close', MB, 'image/webp'))
  })
  it('más de 5 MB o no-imagen rechazados', async () => {
    await assertFails(up(U.inspA, 'organizations/orgA/inspections/2_E1', 6 * MB, 'image/jpeg'))
    await assertFails(up(U.inspA, 'organizations/orgA/inspections/3_E1', 1000, 'application/pdf'))
  })
  it('otra org no sube ni lee', async () => {
    await assertFails(up(U.inspB, 'organizations/orgA/inspections/4_E1', 1000, 'image/jpeg'))
    await assertFails(getBytes(ref(store(U.inspB), 'organizations/orgA/extinguishers/e1_close')))
    await assertSucceeds(getBytes(ref(store(U.inspA), 'organizations/orgA/extinguishers/e1_close')))
  })
  it('organización inactiva: sus usuarios no suben', async () => {
    await assertFails(up(U.inspOff, 'organizations/orgOff/inspections/5_E1', 1000, 'image/jpeg'))
    await assertFails(up(U.adminOff, 'organizations/orgOff/branding/logo.png', 1000, 'image/png'))
    await assertSucceeds(up(U.sa, 'organizations/orgOff/inspections/6_E1', 1000, 'image/jpeg'))
  })
  it('usuario desactivado no sube', async () => {
    await assertFails(up(U.inspBlocked, 'organizations/orgA/inspections/7_E1', 1000, 'image/jpeg'))
  })
  it('sin sesión no se lee ni escribe', async () => {
    const s = env.unauthenticatedContext().storage()
    await assertFails(getBytes(ref(s, 'organizations/orgA/extinguishers/e1_close')))
    await assertFails(uploadBytes(ref(s, 'organizations/orgA/inspections/8'), bytes(10), { contentType: 'image/jpeg' }))
  })
})

describe('rutas antiguas (inspections/**, extinguishers/**): cerradas', () => {
  it('nadie las lee ni escribe, tampoco los autenticados ni el superadmin', async () => {
    for (const uid of [U.inspA, U.legacy, U.adminA, U.sa]) {
      await assertFails(getBytes(ref(store(uid), 'inspections/EYP/old.jpg')))
      await assertFails(getBytes(ref(store(uid), 'extinguishers/EYP/old_context')))
      await assertFails(up(uid, 'inspections/EYP/nuevo.jpg', 100, 'image/jpeg'))
    }
  })
  it('sin sesión no lee', async () => {
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), 'inspections/EYP/old.jpg')))
  })
  it('una cuenta desactivada (incluido un superadmin) no lee fotos de la organización', async () => {
    await assertFails(getBytes(ref(store(U.inspBlocked), 'organizations/orgA/extinguishers/e1_close')))
    await assertFails(getBytes(ref(store(U.saOff), 'organizations/orgA/extinguishers/e1_close')))
    await assertFails(getBytes(ref(store(U.saOff), 'organizations/orgA/branding/logo.png')))
    await assertSucceeds(getBytes(ref(store(U.inspA), 'organizations/orgA/extinguishers/e1_close')))
  })
})

describe('logos de plantillas oficiales', () => {
  const path = 'formatTemplates/t1/logo-1.png'
  it('solo el superadmin sube, y nunca se sobrescribe ni se borra', async () => {
    await assertFails(up(U.adminA, path, 1000, 'image/png'))
    await assertSucceeds(up(U.sa, path, 1000, 'image/png'))
    await assertFails(up(U.sa, path, 1000, 'image/png'))
    await assertFails(deleteObject(ref(store(U.sa), path)))
    await assertSucceeds(getBytes(ref(store(U.inspB), path)))
  })
})

describe('documentos que no existen en Firestore (firestore.get devuelve null)', () => {
  it('cuenta sin perfil: no lee ni escribe nada', async () => {
    for (const path of ['organizations/orgA/branding/logo.png', 'organizations/orgA/extinguishers/e1_close']) {
      await assertFails(getBytes(ref(store('stranger'), path)))
      await assertFails(deleteObject(ref(store('stranger'), path)))
    }
    await assertFails(up('stranger', 'organizations/orgA/inspections/9_E1', 100, 'image/jpeg'))
    await assertFails(up('stranger', 'formatTemplates/t1/logo-9.png', 100, 'image/png'))
    await assertSucceeds(up(U.sa, 'formatTemplates/t1/logo-9.png', 100, 'image/png'))
    await assertFails(getBytes(ref(store('stranger'), 'formatTemplates/t1/logo-9.png')))
    await assertSucceeds(getBytes(ref(store(U.inspA), 'formatTemplates/t1/logo-9.png')))
  })
  it('organización sin documento: sus miembros no suben ni borran; el superadmin sí sube', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users/huerfano'), { role: 'admin', orgId: 'orgGone' }))
    await assertFails(up('huerfano', 'organizations/orgGone/inspections/1_E1', 100, 'image/jpeg'))
    await assertFails(up('huerfano', 'organizations/orgGone/branding/logo.png', 100, 'image/png'))
    await assertSucceeds(up(U.sa, 'organizations/orgGone/inspections/2_E1', 100, 'image/jpeg'))
    await assertFails(deleteObject(ref(store('huerfano'), 'organizations/orgGone/inspections/2_E1')))
  })
})
