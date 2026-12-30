// Permisos sobre extintores e historial inalterable, con el MISMO helper que usa la app.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import {
  collection, deleteDoc, deleteField, disableNetwork, doc, enableNetwork, getDoc, getDocs, serverTimestamp,
  setDoc, updateDoc, waitForPendingWrites, writeBatch,
} from 'firebase/firestore'
import { createEnv, seed, U } from './setup.js'
import { writeExtinguisher } from '../../src/lib/extinguisherWrite.js'
import { purgeExtinguisher } from '../../src/lib/purgeExtinguisher.js'

let env
const as = (uid) => env.authenticatedContext(uid).firestore()
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env.cleanup() })

const SYSTEM = { createdBy: 'Sembrado', importId: 'imp-1', createdAt: new Date('2026-01-01') }
const seedDoc = (data) => env.withSecurityRulesDisabled(ctx =>
  setDoc(doc(ctx.firestore(), 'organizations/orgA/extinguishers/e1'), { serial: 'E1', siteId: 'principal', ...SYSTEM, ...data }))
beforeEach(() => seedDoc())

const refOf = (uid, org = 'orgA', id = 'e1') => doc(as(uid), `organizations/${org}/extinguishers/${id}`)
const who = (uid) => ({ uid, name: `Nombre ${uid}` })
const current = async (ref) => (await getDoc(ref)).data()
const create = (uid, org = 'orgA') => writeExtinguisher(refOf(uid, org, 'nuevo'), 'create', {},
  { serial: 'N-1', zone: 'Torre', createdAt: serverTimestamp(), createdBy: 'N', active: true }, who(uid))
const edit = async (uid, patch = { zone: 'Bodega' }) => {
  const ref = refOf(uid)
  return writeExtinguisher(ref, 'update', await current(ref), patch, who(uid))
}
const remove = async (uid, reason) => writeExtinguisher(refOf(uid), 'delete', await current(refOf(uid)), { deleted: true }, who(uid), reason)
const restore = async (uid) => writeExtinguisher(refOf(uid), 'restore', await current(refOf(uid)), { deleted: false }, who(uid))
const archiveOf = (uid, org = 'orgA', id = 'e1') => doc(as(uid), `organizations/${org}/purgedExtinguishers/${id}`)
// Con los mismos datos que ve cada quien; `extra` para intentar alterar la copia.
const purge = async (uid, { extra = {}, reason = '', org = 'orgA' } = {}) => {
  let data
  await env.withSecurityRulesDisabled(async ctx => { data = (await getDoc(doc(ctx.firestore(), `organizations/${org}/extinguishers/e1`))).data() })
  const ref = refOf(uid, org)
  return purgeExtinguisher(ref, doc(ref.firestore, `organizations/${org}/purgedExtinguishers/e1`), { ...data, ...extra }, who(uid), reason)
}
const logs = async () => {
  let out
  await env.withSecurityRulesDisabled(async ctx => {
    out = (await getDocs(collection(ctx.firestore(), 'organizations/orgA/extinguishers/e1/changes'))).docs.map(d => ({ id: d.id, ...d.data() }))
  })
  return out
}
// Lote armado a mano: para intentar saltarse el helper.
function raw(uid, { patch = { zone: 'X' }, log = {}, changeId = 'c1', withLog = true, point = changeId } = {}) {
  const ref = refOf(uid)
  const batch = writeBatch(ref.firestore)
  batch.update(ref, { ...patch, lastChangeId: point })
  if (withLog) batch.set(doc(ref, 'changes', changeId), {
    action: 'update', by: uid, byName: 'N', at: serverTimestamp(), changes: { zone: { from: null, to: 'X' } }, ...log,
  })
  return batch.commit()
}

describe.each([U.inspA, U.adminA])('%s en su organización', (uid) => {
  it('crea, edita y elimina (recuperable), cada cosa con su registro', async () => {
    await assertSucceeds(create(uid))
    await assertSucceeds(edit(uid))
    await assertSucceeds(remove(uid, 'Vencido'))
    const list = await logs()
    expect(list.map(c => c.action).sort()).toEqual(['delete', 'update'])
    expect(list.find(c => c.action === 'update')).toMatchObject({ by: uid, byName: `Nombre ${uid}`, changes: { zone: { from: null, to: 'Bodega' } } })
    expect(list.find(c => c.action === 'delete').reason).toBe('Vencido')
    expect(await current(refOf(uid))).toMatchObject({ deleted: true, deletedBy: uid })
  })
  it('lee el historial', async () => {
    await edit(uid)
    await assertSucceeds(getDocs(collection(refOf(uid), 'changes')))
  })
})

describe('otra organización', () => {
  it('no crea, edita, elimina, restaura, borra ni lee el historial', async () => {
    for (const uid of [U.inspB, U.adminB]) {
      await assertFails(create(uid))
      await assertFails(raw(uid))
      await assertFails(raw(uid, { patch: { deleted: true, deletedBy: uid, deletedAt: serverTimestamp() }, log: { action: 'delete', changes: {} } }))
      await assertFails(deleteDoc(refOf(uid)))
      await assertFails(getDocs(collection(refOf(uid), 'changes')))
    }
  })
})

describe('sin registro válido se rechaza', () => {
  it('sin lastChangeId nuevo o sin documento en changes', async () => {
    await assertFails(updateDoc(refOf(U.inspA), { zone: 'X' }))
    await assertFails(raw(U.inspA, { withLog: false }))
    await assertFails(setDoc(refOf(U.adminA, 'orgA', 'n2'), { serial: 'N', createdAt: serverTimestamp() }))
    await edit(U.inspA)
    const [old] = await logs()
    await assertFails(raw(U.inspA, { withLog: false, point: old.id })) // reutilizar el anterior
  })
  it('registro de otro uid, a nombre del sistema, con otra hora, otra acción o que omite campos', async () => {
    await assertFails(raw(U.inspA, { log: { by: U.adminA } }))
    await assertFails(raw(U.inspA, { log: { byName: 'Sistema: importación' } }))
    await assertFails(raw(U.inspA, { log: { at: new Date('2026-01-01') } }))
    await assertFails(raw(U.inspA, { log: { action: 'delete' } }))
    await assertFails(raw(U.inspA, { log: { changes: {} } }))
    await assertFails(raw(U.inspA, { patch: { zone: 'X', serial: 'Z' } }))
    await assertSucceeds(raw(U.inspA))
  })
  it('un registro suelto, sin escribir el extintor, se rechaza', async () => {
    await assertFails(setDoc(doc(refOf(U.inspA), 'changes', 'suelto'), { action: 'update', by: U.inspA, byName: 'N', at: serverTimestamp(), changes: {} }))
  })
})

describe('campos de sistema', () => {
  it.each(['orgId', 'createdAt', 'createdBy', 'importId'])('%s no se cambia', async (field) => {
    for (const uid of [U.inspA, U.adminA]) await assertFails(edit(uid, { [field]: 'otro' }))
  })
  it('al crear: sin importId, sin orgId ajeno, con la hora del servidor y sin nacer eliminado', async () => {
    const make = (extra) => writeExtinguisher(refOf(U.inspA, 'orgA', 'n3'), 'create', {}, { serial: 'N', createdAt: serverTimestamp(), ...extra }, who(U.inspA))
    await assertFails(make({ importId: 'x' }))
    await assertFails(make({ orgId: 'orgB' }))
    await assertFails(make({ createdAt: new Date('2020-01-01') }))
    await assertFails(make({ deleted: true }))
  })
})

describe('el historial no se toca', () => {
  it('nadie actualiza ni borra un registro', async () => {
    await edit(U.inspA)
    const [log] = await logs()
    for (const uid of [U.inspA, U.adminA, U.sa]) {
      const ref = doc(refOf(uid), 'changes', log.id)
      await assertFails(updateDoc(ref, { byName: 'otro' }))
      await assertFails(deleteDoc(ref))
    }
  })
})

describe('restaurar y eliminar definitivamente', () => {
  it('el inspector no puede', async () => {
    await remove(U.inspA)
    await assertFails(restore(U.inspA))
    await assertFails(raw(U.inspA, { patch: { deleted: deleteField() }, log: { changes: { deleted: { from: true, to: false } } } }))
    await assertFails(deleteDoc(refOf(U.inspA)))
  })
  it('el admin sí', async () => {
    await remove(U.inspA)
    await assertSucceeds(restore(U.adminA))
    const data = await current(refOf(U.adminA))
    expect(data.deleted).toBe(false)
    expect(data).not.toHaveProperty('deletedBy')
    await assertSucceeds(purge(U.adminA))
  })
})

describe('archivo de eliminados definitivamente', () => {
  it('el admin elimina con archivo: copia exacta y el historial se conserva', async () => {
    await remove(U.inspA)
    await assertSucceeds(purge(U.adminA, { reason: 'Dado de baja' }))
    expect((await getDoc(refOf(U.adminA))).exists()).toBe(false)
    expect((await getDoc(archiveOf(U.adminA))).data()).toMatchObject({ serial: 'E1', purgedBy: U.adminA, reason: 'Dado de baja', deleted: true })
    expect((await getDocs(collection(refOf(U.adminA), 'changes'))).size).toBe(1)
    await assertSucceeds(getDoc(archiveOf(U.sa)))
    for (const uid of [U.inspA, U.adminB]) await assertFails(getDoc(archiveOf(uid)))
  })
  it('sin archivo, o solo el archivo, se rechaza', async () => {
    await assertFails(deleteDoc(refOf(U.adminA)))
    await assertFails(setDoc(archiveOf(U.adminA), { serial: 'E1', siteId: 'principal', ...SYSTEM, purgedBy: U.adminA, purgedByName: 'A', purgedAt: serverTimestamp() }))
  })
  it('la copia alterada, a nombre de otro o por quien no es el admin, se rechaza', async () => {
    await assertFails(purge(U.adminA, { extra: { serial: 'OTRO' } }))
    await assertFails(purge(U.adminA, { extra: { inventado: 1 } }))
    for (const uid of [U.inspA, U.adminB, U.sa]) await assertFails(purge(uid))
    const ref = refOf(U.adminA)
    const batch = writeBatch(ref.firestore)
    batch.set(doc(ref.firestore, 'organizations/orgA/purgedExtinguishers/e1'), { serial: 'E1', siteId: 'principal', ...SYSTEM, purgedBy: U.inspA, purgedByName: 'A', purgedAt: serverTimestamp() })
    batch.delete(ref)
    await assertFails(batch.commit())
  })
  it('el archivo no se modifica ni se borra', async () => {
    await assertSucceeds(purge(U.adminA))
    for (const uid of [U.adminA, U.inspA, U.sa]) {
      await assertFails(updateDoc(archiveOf(uid), { serial: 'otro' }))
      await assertFails(deleteDoc(archiveOf(uid)))
    }
  })
})

describe('superadmin (modo soporte), inactivos y desactivados', () => {
  it('leen (salvo el desactivado) pero no escriben', async () => {
    await assertSucceeds(getDocs(collection(refOf(U.sa), 'changes')))
    for (const uid of [U.sa, U.saOff, U.inspBlocked]) await assertFails(raw(uid))
    await assertFails(create(U.sa))
    await assertFails(deleteDoc(refOf(U.sa)))
    for (const uid of [U.inspOff, U.adminOff]) await assertFails(create(uid, 'orgOff'))
  })
})

describe('sin conexión', () => {
  it('editar sin red sube el extintor y su registro juntos al reconectar', async () => {
    const db = as(U.inspA)
    const ref = doc(db, 'organizations/orgA/extinguishers/e1')
    const before = await current(ref)
    await disableNetwork(db)
    const sent = writeExtinguisher(ref, 'update', before, { zone: 'Bodega' }, who(U.inspA))
    expect(await logs()).toEqual([]) // nada en el servidor todavía
    await enableNetwork(db)
    await sent
    await waitForPendingWrites(db)
    const [log] = await logs()
    expect(await current(refOf(U.adminA))).toMatchObject({ zone: 'Bodega', lastChangeId: log.id })
  })
})
