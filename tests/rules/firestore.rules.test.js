import { describe, it, beforeAll, beforeEach, afterAll } from 'vitest'
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, writeBatch, serverTimestamp } from 'firebase/firestore'
import { createEnv, seed, U } from './setup.js'
import { purgeExtinguisher } from '../../src/lib/purgeExtinguisher.js'
import { writeExtinguisher } from '../../src/lib/extinguisherWrite.js'

let env
const as = (uid) => env.authenticatedContext(uid).firestore()
// Las escrituras de extintores llevan su registro (detalle en extinguisher-history.test.js).
const newExt = (db, uid, path) => writeExtinguisher(doc(db, path), 'create', {}, { serial: 'N', siteId: 'principal', createdAt: serverTimestamp() }, { uid })
const editExt = (db, uid, path, patch) => writeExtinguisher(doc(db, path), 'update', {}, patch, { uid })

beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env.cleanup() })

describe('aislamiento entre organizaciones', () => {
  it('usuario de la org A lee su propia org', async () => {
    await assertSucceeds(getDoc(doc(as(U.inspA), 'organizations/orgA/extinguishers/e1')))
    await assertSucceeds(getDocs(collection(as(U.adminA), 'organizations/orgA/reports')))
  })
  it('usuario de la org A NO lee ni escribe en la org B', async () => {
    for (const uid of [U.inspA, U.adminA]) {
      const db = as(uid)
      await assertFails(getDoc(doc(db, 'organizations/orgB/extinguishers/e1')))
      await assertFails(getDocs(collection(db, 'organizations/orgB/reports')))
      await assertFails(getDoc(doc(db, 'organizations/orgB')))
      await assertFails(setDoc(doc(db, 'organizations/orgB/extinguishers/nuevo'), { serial: 'N' }))
      await assertFails(updateDoc(doc(db, 'organizations/orgB/extinguishers/e1'), { serial: 'hack' }))
      await assertFails(addDoc(collection(db, 'organizations/orgB/reports'), { date: 'x' }))
      await assertFails(setDoc(doc(db, 'organizations/orgB/sites/otra'), { name: 'x' }))
    }
  })
  it('sin sesión no se lee nada', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'organizations/orgA')))
    await assertFails(getDoc(doc(db, 'users/inspA')))
  })
  it('un usuario desactivado no accede', async () => {
    await assertFails(getDoc(doc(as(U.inspBlocked), 'organizations/orgA/extinguishers/e1')))
  })
})

describe('inspector', () => {
  it('puede leer extintores, crear informes y usar el borrador', async () => {
    const db = as(U.inspA)
    await assertSucceeds(getDoc(doc(db, 'organizations/orgA/extinguishers/e1')))
    await assertSucceeds(addDoc(collection(db, 'organizations/orgA/reports'), { date: '2026-02-02', inspectorUid: U.inspA }))
    await assertSucceeds(setDoc(doc(db, 'organizations/orgA/drafts/inspA'), { inspected: [] }))
    await assertSucceeds(getDoc(doc(db, 'organizations/orgA/sites/principal')))
  })
  it('registra y edita extintores de su organización, siempre con registro', async () => {
    const db = as(U.inspA)
    await assertSucceeds(newExt(db, U.inspA, 'organizations/orgA/extinguishers/nuevo'))
    await assertSucceeds(editExt(db, U.inspA, 'organizations/orgA/extinguishers/e1', { photoClose: 'x' }))
    await assertFails(updateDoc(doc(db, 'organizations/orgA/extinguishers/e1'), { zone: 'Bodega' }))
  })
  it('NO borra extintores ni informes', async () => {
    const db = as(U.inspA)
    await assertFails(deleteDoc(doc(db, 'organizations/orgA/extinguishers/e1')))
    await assertFails(deleteDoc(doc(db, 'organizations/orgA/reports/r1')))
  })
  it('NO edita informes', async () => {
    await assertFails(updateDoc(doc(as(U.inspA), 'organizations/orgA/reports/r1'), { totalOk: 99 }))
  })
  it('NO crea, edita ni borra sedes', async () => {
    const db = as(U.inspA)
    await assertFails(setDoc(doc(db, 'organizations/orgA/sites/nueva'), { name: 'N' }))
    await assertFails(updateDoc(doc(db, 'organizations/orgA/sites/principal'), { name: 'X' }))
    await assertFails(deleteDoc(doc(db, 'organizations/orgA/sites/principal')))
  })
  it('NO edita la organización', async () => {
    await assertFails(updateDoc(doc(as(U.inspA), 'organizations/orgA'), { name: 'Hack' }))
  })
})

describe('perfil propio', () => {
  it('puede editar campos no privilegiados', async () => {
    await assertSucceeds(updateDoc(doc(as(U.inspA), 'users/inspA'), { fcmToken: 't', name: 'Nuevo nombre' }))
  })
  it('NO cambia su propio role, orgId, active ni airportCode', async () => {
    for (const uid of [U.inspA, U.adminA]) {
      const ref = doc(as(uid), `users/${uid}`)
      await assertFails(updateDoc(ref, { role: 'superadmin' }))
      await assertFails(updateDoc(ref, { role: uid === U.inspA ? 'admin' : 'inspector' })) // cambia el rol propio
      await assertFails(updateDoc(ref, { orgId: 'orgB' }))
      await assertFails(updateDoc(ref, { active: false }))
      await assertFails(updateDoc(ref, { airportCode: 'BOG' }))
    }
  })
  it('un usuario no lee perfiles ajenos', async () => {
    await assertFails(getDoc(doc(as(U.inspA), 'users/adminA')))
  })
})

describe('admin de la organización', () => {
  it('administra extintores, informes y sedes de su org', async () => {
    const db = as(U.adminA)
    await assertSucceeds(newExt(db, U.adminA, 'organizations/orgA/extinguishers/nuevo'))
    await assertSucceeds(editExt(db, U.adminA, 'organizations/orgA/extinguishers/e1', { zone: 'Bodega' }))
    const ref = doc(db, 'organizations/orgA/extinguishers/e1')
    await assertFails(deleteDoc(ref)) // sin archivo no se elimina
    await assertSucceeds(purgeExtinguisher(ref, doc(db, 'organizations/orgA/purgedExtinguishers/e1'), (await getDoc(ref)).data(), { uid: U.adminA, name: 'Admin A' }))
    await assertFails(updateDoc(doc(db, 'organizations/orgA/reports/r1'), { totalOk: 1 })) // informes inmutables
    await assertSucceeds(deleteDoc(doc(db, 'organizations/orgA/reports/r1')))
    await assertSucceeds(setDoc(doc(db, 'organizations/orgA/sites/nueva'), { name: 'N', active: true, zones: [] }))
    await assertSucceeds(updateDoc(doc(db, 'organizations/orgA/sites/principal'), { zones: ['Bodega'] }))
  })
  it('edita solo los campos de identidad de su organización', async () => {
    const ref = doc(as(U.adminA), 'organizations/orgA')
    await assertSucceeds(updateDoc(ref, {
      name: 'Nuevo', nit: '9', city: 'Bogotá', logoUrl: 'https://x/y.png', formCode: 'C', formVersion: '1',
      formApprovalDate: '01/01/2026', signatureLabels: { inspector: 'Insp' }, updatedAt: new Date(),
    }))
  })
  it('NO cambia sector ni active de su organización', async () => {
    const ref = doc(as(U.adminA), 'organizations/orgA')
    await assertFails(updateDoc(ref, { sector: 'Hospital' }))
    await assertFails(updateDoc(ref, { active: false }))
    await assertFails(updateDoc(ref, { name: 'Ok', sector: 'Hospital' }))
  })
  it('NO crea ni borra organizaciones', async () => {
    const db = as(U.adminA)
    await assertFails(setDoc(doc(db, 'organizations/nueva'), { name: 'N' }))
    await assertFails(deleteDoc(doc(db, 'organizations/orgA')))
  })
  it('NO crea usuarios desde el navegador (solo createOrgUser, en el servidor)', async () => {
    const db = as(U.adminA)
    await assertFails(setDoc(doc(db, 'users/nuevo1'), { name: 'N', role: 'inspector', orgId: 'orgA' }))
    await assertFails(setDoc(doc(db, 'users/nuevo2'), { name: 'N', role: 'admin', orgId: 'orgA' }))
  })
  it('NO crea superadmins ni usuarios de otra org ni sin org', async () => {
    const db = as(U.adminA)
    await assertFails(setDoc(doc(db, 'users/x1'), { name: 'N', role: 'superadmin' }))
    await assertFails(setDoc(doc(db, 'users/x2'), { name: 'N', role: 'superadmin', orgId: 'orgA' }))
    await assertFails(setDoc(doc(db, 'users/x3'), { name: 'N', role: 'inspector', orgId: 'orgB' }))
    await assertFails(setDoc(doc(db, 'users/x4'), { name: 'N', role: 'inspector' }))
  })
  it('edita usuarios de su org pero no los eleva a superadmin ni los saca de la org', async () => {
    const ref = doc(as(U.adminA), 'users/inspA')
    await assertSucceeds(updateDoc(ref, { active: false }))
    await assertFails(updateDoc(ref, { role: 'admin' }))
    await assertFails(updateDoc(ref, { role: 'superadmin' }))
    await assertFails(updateDoc(ref, { orgId: 'orgB' }))
  })
  it('NO edita ni lee usuarios de otra org, ni borra usuarios', async () => {
    const db = as(U.adminA)
    await assertFails(updateDoc(doc(db, 'users/inspB'), { active: false }))
    await assertFails(getDoc(doc(db, 'users/inspB')))
    await assertFails(deleteDoc(doc(db, 'users/inspA')))
  })
  it('NO degrada ni desactiva a otro admin de su org (no puede saltarse deleteOrgUser)', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users/adminA2'), { name: 'A2', role: 'admin', orgId: 'orgA' }))
    const ref = doc(as(U.adminA), 'users/adminA2')
    await assertFails(updateDoc(ref, { role: 'inspector' }))
    await assertFails(updateDoc(ref, { active: false }))
  })
  it('NO lee usuarios, extintores, informes ni sedes de otra org', async () => {
    const db = as(U.adminA)
    await assertFails(getDoc(doc(db, 'users/inspB')))
    await assertFails(getDocs(query(collection(db, 'users'), where('orgId', '==', 'orgB'))))
    for (const col of ['extinguishers', 'reports', 'sites']) {
      await assertFails(getDocs(collection(db, `organizations/orgB/${col}`)))
    }
    await assertFails(getDoc(doc(db, 'organizations/orgB')))
  })
  it('lista usuarios solo de su org', async () => {
    const db = as(U.adminA)
    await assertSucceeds(getDocs(query(collection(db, 'users'), where('orgId', '==', 'orgA'))))
    await assertFails(getDocs(query(collection(db, 'users'), where('orgId', '==', 'orgB'))))
    await assertFails(getDocs(collection(db, 'users')))
  })
})

describe('superadmin', () => {
  it('ve todo, crea organizaciones y cambia sector/active', async () => {
    const db = as(U.sa)
    await assertSucceeds(getDoc(doc(db, 'organizations/orgB/extinguishers/e1')))
    await assertSucceeds(getDocs(collection(db, 'organizations')))
    await assertSucceeds(getDocs(collection(db, 'users')))
    await assertSucceeds(setDoc(doc(db, 'organizations/nueva'), { name: 'N', nit: '5', sector: 'Hospital', active: true }))
    await assertSucceeds(updateDoc(doc(db, 'organizations/orgA'), { sector: 'Hospital', active: false }))
  })
  it('NO crea ni elimina usuarios desde el navegador (lo hace el servidor)', async () => {
    const db = as(U.sa)
    await assertFails(setDoc(doc(db, 'users/otroSA'), { name: 'SA2', role: 'superadmin' }))
    await assertFails(deleteDoc(doc(db, 'users/inspB')))
  })
})

describe('airports/ (modelo anterior) está cerrado', () => {
  it('nadie lee ni escribe: ni legado, ni admin, ni superadmin', async () => {
    for (const uid of [U.legacy, U.inspA, U.adminA, U.sa]) {
      const db = as(uid)
      await assertFails(getDoc(doc(db, 'airports/EYP/extinguishers/x1')))
      await assertFails(getDocs(collection(db, 'airports/EYP/extinguishers')))
      await assertFails(setDoc(doc(db, 'airports/EYP/extinguishers/x2'), { serial: 'X2' }))
      await assertFails(deleteDoc(doc(db, 'airports/EYP/extinguishers/x1')))
    }
  })
})

describe('cuenta desactivada', () => {
  it('un inspector o admin desactivado no lee nada de su empresa ni escribe', async () => {
    const db = as(U.inspBlocked)
    await assertFails(getDoc(doc(db, 'organizations/orgA')))
    await assertFails(getDocs(collection(db, 'organizations/orgA/extinguishers')))
    await assertFails(getDocs(collection(db, 'organizations/orgA/reports')))
    await assertFails(addDoc(collection(db, 'organizations/orgA/reports'), { date: 'x', inspectorUid: U.inspBlocked }))
    await assertFails(setDoc(doc(db, 'organizations/orgA/drafts/' + U.inspBlocked), { inspected: [] }))
  })
  it('un superadmin desactivado tampoco lee ni escribe nada', async () => {
    const db = as(U.saOff)
    await assertFails(getDoc(doc(db, 'organizations/orgA')))
    await assertFails(getDocs(collection(db, 'organizations')))
    await assertFails(getDoc(doc(db, 'organizations/orgB/extinguishers/e1')))
    await assertFails(getDoc(doc(db, 'users/inspA')))
    await assertFails(setDoc(doc(db, 'organizations/nueva'), { name: 'N', nit: '9', sector: 'Hospital', active: true }))
    await assertFails(deleteDoc(doc(db, 'organizations/orgB/reports/r1')))
  })
})

describe('organización inactiva', () => {
  it('sus usuarios pueden leer pero no escriben nada', async () => {
    for (const uid of [U.inspOff, U.adminOff]) {
      const db = as(uid)
      await assertSucceeds(getDoc(doc(db, 'organizations/orgOff/extinguishers/e1')))
      await assertFails(newExt(db, uid, 'organizations/orgOff/extinguishers/nuevo'))
      await assertFails(editExt(db, uid, 'organizations/orgOff/extinguishers/e1', { zone: 'x' }))
      await assertFails(addDoc(collection(db, 'organizations/orgOff/reports'), { date: 'x' }))
      await assertFails(setDoc(doc(db, 'organizations/orgOff/drafts/' + uid), { inspected: [] }))
    }
  })
  it('su admin no edita sedes, organización ni usuarios', async () => {
    const db = as(U.adminOff)
    await assertFails(setDoc(doc(db, 'organizations/orgOff/sites/nueva'), { name: 'N' }))
    await assertFails(updateDoc(doc(db, 'organizations/orgOff'), { name: 'Nuevo' }))
    await assertFails(updateDoc(doc(db, 'users/inspOff'), { active: false }))
    await assertFails(setDoc(doc(db, 'users/nuevo'), { name: 'N', role: 'inspector', orgId: 'orgOff' }))
  })
  it('el superadmin sí puede escribir (y reactivarla)', async () => {
    const db = as(U.sa)
    await assertSucceeds(setDoc(doc(db, 'organizations/orgOff/sites/nueva'), { name: 'N' }))
    await assertFails(newExt(db, U.sa, 'organizations/orgOff/extinguishers/nuevo')) // en soporte no escribe extintores
    await assertSucceeds(updateDoc(doc(db, 'organizations/orgOff'), { active: true }))
  })
})

describe('borrador por usuario (drafts/{uid})', () => {
  const draft = (org, uid) => `organizations/${org}/drafts/${uid}`
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), draft('orgA', 'inspB2')), { inspected: [1] }))
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), draft('orgA', U.inspA)), { inspected: [1] }))
  })
  it('el dueño lee, escribe y borra el suyo', async () => {
    const db = as(U.inspA)
    await assertSucceeds(getDoc(doc(db, draft('orgA', U.inspA))))
    await assertSucceeds(setDoc(doc(db, draft('orgA', U.inspA)), { inspected: [1, 2] }))
    await assertSucceeds(deleteDoc(doc(db, draft('orgA', U.inspA))))
  })
  it('el inspector A no lee, sobrescribe ni borra el borrador de otro inspector', async () => {
    const db = as(U.inspA)
    await assertFails(getDoc(doc(db, draft('orgA', 'inspB2'))))
    await assertFails(setDoc(doc(db, draft('orgA', 'inspB2')), { inspected: [] }))
    await assertFails(deleteDoc(doc(db, draft('orgA', 'inspB2'))))
  })
  it('un admin de la misma empresa puede borrarlo, pero no leerlo ni escribirlo', async () => {
    const db = as(U.adminA)
    await assertFails(getDoc(doc(db, draft('orgA', U.inspA))))
    await assertFails(setDoc(doc(db, draft('orgA', U.inspA)), { inspected: [] }))
    await assertSucceeds(deleteDoc(doc(db, draft('orgA', U.inspA))))
  })
  it('un admin de otra empresa no lo borra', async () => {
    await assertFails(deleteDoc(doc(as(U.adminB), draft('orgA', U.inspA))))
  })
  it('la ruta antigua drafts/current ya no sirve a un inspector', async () => {
    await assertFails(setDoc(doc(as(U.inspA), draft('orgA', 'current')), { inspected: [] }))
  })
})

describe('informes íntegros', () => {
  const mk = (db, org, data) => setDoc(doc(db, `organizations/${org}/reports/nuevo`), { date: '2026-03-03', items: [], ...data })
  it('flujo normal: el inspector crea su informe con su propio uid', async () => {
    await assertSucceeds(mk(as(U.inspA), 'orgA', { inspectorUid: U.inspA, inspectorName: 'Insp A', orgId: 'orgA' }))
  })
  it('un admin también puede crear el suyo', async () => {
    await assertSucceeds(mk(as(U.adminA), 'orgA', { inspectorUid: U.adminA }))
  })
  it('falsificar inspectorUid se deniega', async () => {
    await assertFails(mk(as(U.inspA), 'orgA', { inspectorUid: U.adminA }))
    await assertFails(mk(as(U.inspA), 'orgA', { inspectorUid: '' }))
    await assertFails(mk(as(U.inspA), 'orgA', {}))
  })
  it('orgId falso en el cuerpo se deniega', async () => {
    await assertFails(mk(as(U.inspA), 'orgA', { inspectorUid: U.inspA, orgId: 'orgB' }))
  })
  it('crear con una cuenta desactivada se deniega', async () => {
    await assertFails(mk(as(U.inspBlocked), 'orgA', { inspectorUid: U.inspBlocked }))
  })
  it('crear en otra empresa o sin ser inspector/admin se deniega', async () => {
    await assertFails(mk(as(U.inspA), 'orgB', { inspectorUid: U.inspA }))
    await assertFails(mk(as(U.sa), 'orgA', { inspectorUid: U.sa }))
  })
  it('editar el informe de otro (o el propio) se deniega, también al admin y al superadmin', async () => {
    await assertSucceeds(mk(as(U.inspA), 'orgA', { inspectorUid: U.inspA }))
    for (const uid of [U.inspA, U.adminA, U.sa]) {
      await assertFails(updateDoc(doc(as(uid), 'organizations/orgA/reports/nuevo'), { totalOk: 99 }))
      await assertFails(updateDoc(doc(as(uid), 'organizations/orgA/reports/nuevo'), { inspectorUid: 'otro' }))
    }
  })
  it('borrar: el inspector no; el admin de la empresa y el superadmin sí; el admin de otra empresa no', async () => {
    await assertFails(deleteDoc(doc(as(U.inspA), 'organizations/orgA/reports/r1')))
    await assertFails(deleteDoc(doc(as(U.adminB), 'organizations/orgA/reports/r1')))
    await assertSucceeds(deleteDoc(doc(as(U.adminA), 'organizations/orgA/reports/r1')))
    await assertSucceeds(deleteDoc(doc(as(U.sa), 'organizations/orgB/reports/r1')))
  })
})

describe('plantillas oficiales', () => {
  beforeEach(() => env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'formatTemplates/t1'), { name: 'T1' })
  }))
  it('cualquier usuario activo las lee; desactivado o sin sesión, no', async () => {
    for (const uid of [U.sa, U.adminA, U.inspB]) await assertSucceeds(getDocs(collection(as(uid), 'formatTemplates')))
    await assertFails(getDoc(doc(as(U.inspBlocked), 'formatTemplates/t1')))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'formatTemplates/t1')))
  })
  it('el admin y el inspector NO las escriben', async () => {
    for (const uid of [U.adminA, U.inspA]) {
      const db = as(uid)
      await assertFails(setDoc(doc(db, 'formatTemplates/nueva'), { name: 'x' }))
      await assertFails(updateDoc(doc(db, 'formatTemplates/t1'), { formCode: 'x' }))
      await assertFails(deleteDoc(doc(db, 'formatTemplates/t1')))
      await assertFails(setDoc(doc(db, 'templateUsage/t1'), { orgIds: [] }))
    }
  })
  it('el superadmin crea, edita y borra una que nadie usa', async () => {
    const db = as(U.sa)
    await assertSucceeds(setDoc(doc(db, 'formatTemplates/nueva'), { name: 'x' }))
    await assertSucceeds(updateDoc(doc(db, 'formatTemplates/t1'), { formCode: 'y' }))
    await assertSucceeds(deleteDoc(doc(db, 'formatTemplates/t1')))
  })
  it('no se borra una plantilla en uso', async () => {
    const db = as(U.sa)
    await assertSucceeds(setDoc(doc(db, 'templateUsage/t1'), { orgIds: ['orgA'] }))
    await assertFails(deleteDoc(doc(db, 'formatTemplates/t1')))
  })
})

describe('organización con plantilla oficial', () => {
  beforeEach(() => env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'formatTemplates/t1'), { name: 'T1' })
    await setDoc(doc(db, 'formatTemplates/t2'), { name: 'T2' })
    await setDoc(doc(db, 'templateUsage/t1'), { orgIds: ['orgA'] })
    await updateDoc(doc(db, 'organizations/orgA'), { templateId: 't1', icaoCode: 'SKYP' })
  }))
  const orgA = (uid) => doc(as(uid), 'organizations/orgA')
  const header = { logoUrl: 'https://x/y.png', formCode: 'C', formVersion: '1', formApprovalDate: '1/1/2026', signatureLabels: { inspector: 'X' }, templateId: '', icaoCode: 'SKBO', name: 'Otro' }

  it('el admin NO cambia el encabezado, la plantilla, el código OACI ni el nombre', async () => {
    for (const [k, v] of Object.entries(header)) await assertFails(updateDoc(orgA(U.adminA), { [k]: v }))
  })
  it('con plantilla el admin no cambia el NIT; el superadmin sí', async () => {
    await assertFails(updateDoc(orgA(U.adminA), { nit: '5' }))
    await assertSucceeds(updateDoc(orgA(U.sa), { nit: '5' }))
  })
  it('el admin sí cambia stationLeader y ciudad', async () => {
    await assertSucceeds(updateDoc(orgA(U.adminA), { stationLeader: 'Ana', city: 'Yopal' }))
  })
  it('el superadmin cambia todo eso', async () => {
    await assertSucceeds(updateDoc(orgA(U.sa), { formCode: 'C', name: 'Oficial', icaoCode: 'SKBO', stationLeader: 'B' }))
    await assertFails(updateDoc(orgA(U.sa), { icaoCode: 'sk1' }))
  })
  it('sin plantilla el admin edita como hoy, pero no asigna plantilla ni OACI', async () => {
    const orgB = doc(as(U.adminB), 'organizations/orgB')
    await assertSucceeds(updateDoc(orgB, { name: 'N', logoUrl: 'https://x', formCode: 'C', signatureLabels: {}, stationLeader: 'L' }))
    await assertFails(updateDoc(orgB, { templateId: 't1' }))
    await assertFails(updateDoc(orgB, { icaoCode: 'SKYP' }))
  })
  it('asignar o quitar la plantilla exige anotar el uso, y una plantilla en uso no se borra', async () => {
    const db = as(U.sa)
    await assertFails(updateDoc(orgA(U.sa), { templateId: 't2' }))
    await assertFails(updateDoc(orgA(U.sa), { templateId: '' }))
    await assertFails(deleteDoc(doc(db, 'formatTemplates/t1')))
    const batch = writeBatch(db)
    batch.update(doc(db, 'organizations/orgA'), { templateId: 't2' })
    batch.set(doc(db, 'templateUsage/t1'), { orgIds: [] })
    batch.set(doc(db, 'templateUsage/t2'), { orgIds: ['orgA'] })
    await assertSucceeds(batch.commit())
    await assertSucceeds(deleteDoc(doc(db, 'formatTemplates/t1')))
    await assertFails(deleteDoc(doc(db, 'formatTemplates/t2')))
  })
})
