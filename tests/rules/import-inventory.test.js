// importExtinguishers / undoImport contra el emulador de Firestore, y reglas de `imports`.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { createEnv, seed, U, PROJECT_ID } from './setup.js'
import { syncShared } from '../../scripts/sync-functions-shared.mjs'
import { EXTINGUISHER_SCHEMA, shapeOf } from '../../src/test/extinguisherSchema.js'
import { todayKey } from '../../src/utils/dates.js'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
let env, app, db, cores
beforeAll(async () => {
  syncShared()
  cores = await import('../../functions/importInventory.js')
  env = await createEnv(); app = initializeApp({ projectId: PROJECT_ID }, 'import-test'); db = getFirestore(app)
})
afterAll(async () => { await env.cleanup(); await deleteApp(app) })

const ID = 'import-000001'
const report = { date: '2026-01-01', items: [] }
const template = { name: 'oficial' }
beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  await db.doc('organizations/orgA/sites/principal').set({ name: 'Principal', active: true, zones: ['Torre'] })
  await db.doc('organizations/orgA/reports/r1').set(report)
  await db.doc('formatTemplates/t1').set(template)
})

const call = (core, uid, data) => core({ db, fv: FieldValue, caller: uid ? { uid } : undefined, data: { orgId: 'orgA', ...data } })
const dry = (rows, uid = U.adminA) => call(cores.importExtinguishersCore, uid, { rows })
const confirm = (rows, uid = U.adminA, importId = ID) => call(cores.importExtinguishersCore, uid, { rows, mode: 'confirm', importId, fileName: 'inv.xlsx' })
const undo = (uid = U.adminA) => call(cores.undoImportCore, uid, { importId: ID })
const row = (serial, over = {}) => ({ serial, zone: 'torre', exactLocation: 'puerta 1', type: 'co2', capacity: '10', ...over })
const exts = async () => (await db.collection('organizations/orgA/extinguishers').get()).docs.map(d => ({ id: d.id, ...d.data() }))
const read = async (path) => (await db.doc(path).get()).data()

const ROWS = [
  row(' a-1 ', { placa: 'p-1', expiryDate: '31/01/2027', homolograma: 'Sin holograma', capacity: '4,5' }),
  row('a-2', { zone: 'bodega  norte' }),
  row('e 1'),                          // ya existe E1
  row('r-1', { placa: 'X' }), row('R1', { placa: 'Y' }), // repetidos en el archivo
  row('s-1', { sede: 'Otra sede' }),
  row('t-1', { type: 'Gas', expiryDate: '31/02/2027', zone: 'fantasma' }),
]

describe('importExtinguishers', () => {
  it('permisos: inspector, admin de otra organización y sin sesión rechazados', async () => {
    for (const uid of [U.inspA, U.adminB, U.saOff]) await expect(confirm([row('a')], uid)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(confirm([row('a')], null)).rejects.toMatchObject({ code: 'unauthenticated' })
    await expect(call(cores.importExtinguishersCore, U.adminOff, { orgId: 'orgOff', rows: [row('a')] })).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await confirm([row('a')], U.sa)).created).toBe(1)
  })
  it('dryRun (por defecto) informa y no escribe nada', async () => {
    const before = await exts()
    const r = await dry(ROWS)
    expect(r).toMatchObject({ ready: 2, withErrors: 5, newZones: [{ siteId: 'principal', site: 'Principal', zone: 'Bodega norte' }] })
    const at = r.errors.map(e => [e.row, e.field])
    expect(at).toEqual(expect.arrayContaining([[4, 'serial'], [5, 'serial'], [6, 'serial'], [7, 'sede'], [8, 'type'], [8, 'expiryDate']]))
    expect(r.errors.filter(e => e.duplicate).map(e => e.row)).toEqual([4, 5, 6])
    expect(await exts()).toEqual(before)
    expect((await db.collection('organizations/orgA/imports').get()).size).toBe(0)
    expect((await read('organizations/orgA/sites/principal')).zones).toEqual(['Torre'])
  })
  it('ubicación vacía y fechas incoherentes bloquean la fila, con fila y columna', async () => {
    const today = todayKey()
    const r = await dry([
      row('a', { exactLocation: '   ' }),
      row('b', { lastRecharge: '2099-01-01' }),
      row('c', { lastHydroTest: '2099-01-01' }),
      row('d', { lastRecharge: '2025-05-05', expiryDate: '2025-05-05' }),
      row('e', { lastRecharge: today, lastHydroTest: today, expiryDate: '2099-01-01' }),
    ])
    expect(r.ready).toBe(1)
    expect(r.errors.map(e => [e.row, e.field, e.message])).toEqual([
      [2, 'exactLocation', 'Campo obligatorio'],
      [3, 'lastRecharge', 'No puede ser posterior a hoy'],
      [4, 'lastHydroTest', 'No puede ser posterior a hoy'],
      [5, 'expiryDate', 'Debe ser posterior a la última recarga'],
    ])
  })
  it('unidad o capacidad inusual avisan y la fila igual se importa; 0 sí es error', async () => {
    const rows = [
      row('a', { type: 'CO2', capacityUnit: 'L' }),
      row('b', { type: 'Agua', capacityUnit: 'lb' }),
      row('c', { capacity: '161' }),
      row('d', { type: 'Agua', capacity: '200', capacityUnit: 'L' }),
      row('e', { capacity: '0' }),
    ]
    const r = await dry(rows)
    expect(r).toMatchObject({ ready: 4, withErrors: 1 })
    expect(r.warnings.map(w => [w.row, w.field])).toEqual([[2, 'capacityUnit'], [3, 'capacityUnit'], [4, 'capacity']])
    expect((await confirm(rows)).created).toBe(4)
  })
  it('capacidad en formato colombiano: miles en gramos, coma decimal en lb', async () => {
    const rows = [row('a', { capacityUnit: 'g', capacity: '2.500' }), row('b', { capacityUnit: 'lb', capacity: '2,5' }), row('c', { capacityUnit: 'g', capacity: '2,5' })]
    expect((await dry(rows)).errors.map(e => [e.row, e.field])).toEqual([[4, 'capacity']])
    await confirm(rows)
    expect(Object.fromEntries((await exts()).filter(e => e.importId === ID).map(e => [e.serial, e.capacity]))).toEqual({ A: '2500', B: '2.5' })
  })
  it('acepta los textos de Excel y guarda códigos; g y gal; PQS obliga a elegir el intervalo', async () => {
    const rows = [
      row('a', { type: 'PQS ABC', hydroIntervalYears: '12 años', capacityUnit: 'lb', homolograma: 'No aplica' }),
      row('b', { type: 'Solkaflam 123', capacityUnit: 'g', capacity: '2500' }),
      row('c', { type: 'Químico húmedo K', capacityUnit: 'GAL', capacity: '2', hydroIntervalYears: 'No aplica' }),
      row('d', { type: 'Purple-K' }),
      row('e', { hydroIntervalYears: '31' }),
      row('f', { type: 'PQS BC', hydroIntervalYears: '7', capacity: '160001', capacityUnit: 'g' }),
    ]
    const r = await dry(rows)
    expect(r.errors.map(e => [e.row, e.field])).toEqual([[5, 'hydroIntervalYears'], [6, 'hydroIntervalYears']])
    expect(r.warnings.map(w => [w.row, w.field])).toEqual([[7, 'capacity']])
    await confirm(rows)
    const by = Object.fromEntries((await exts()).map(e => [e.serial, e]))
    expect(by.A).toMatchObject({ type: 'pqs_abc', hydroIntervalYears: 12, homolograma: 'no_aplica' })
    expect(by.B).toMatchObject({ type: 'solkaflam', capacityUnit: 'g', hydroIntervalYears: 12 })
    expect(by.C).toMatchObject({ type: 'quimico_k', capacityUnit: 'gal', hydroIntervalYears: 'no_aplica' })
    expect(by.F).toMatchObject({ type: 'pqs_bc', hydroIntervalYears: 7 })
  })
  it('confirm crea solo los válidos, con el esquema del formulario; zona nueva y registro', async () => {
    const r = await confirm(ROWS)
    expect(r).toMatchObject({ created: 2, withErrors: 5 })
    const created = (await exts()).filter(e => e.importId === ID)
    expect(created.map(e => e.serial).sort()).toEqual(['A-1', 'A-2'])
    const data = { ...created.find(e => e.serial === 'A-1') }
    delete data.id; delete data.importId
    const { lastChangeId } = data; delete data.lastChangeId
    const log = await read(`organizations/orgA/extinguishers/${ID}_0/changes/${lastChangeId}`)
    expect(log).toMatchObject({ action: 'create', by: U.adminA, byName: 'Sistema: importación', changes: { serial: { from: null, to: 'A-1' } } })
    expect(shapeOf(data)).toEqual(EXTINGUISHER_SCHEMA)
    expect(data).toMatchObject({ placa: 'P-1', zone: 'Torre', type: 'co2', capacity: '4.5', capacityUnit: 'kg', expiryDate: '2027-01-31',
      lastHydroTest: '', hydroIntervalYears: 5, homolograma: 'sin_holograma', siteId: 'principal', createdBy: 'Admin A', active: true })
    expect((await read('organizations/orgA/sites/principal')).zones).toEqual(['Torre', 'Bodega norte'])
    expect(await read(`organizations/orgA/imports/${ID}`)).toMatchObject({ status: 'done', uid: U.adminA, fileName: 'inv.xlsx', total: 7, created: 2, withErrors: 5 })
    expect(await read('organizations/orgA/reports/r1')).toEqual(report)
    expect(await read('formatTemplates/t1')).toEqual(template)
  })
  it('el mismo importId dos veces no duplica, ni llamando a la vez', async () => {
    const results = await Promise.allSettled([confirm([row('a')]), confirm([row('a')])])
    expect(results.some(r => r.status === 'fulfilled')).toBe(true)
    expect((await confirm([row('a')])).created).toBe(1)
    expect((await exts()).filter(e => e.serial === 'A')).toHaveLength(1)
  })
  it('más de 500 filas se escriben en varios lotes', async () => {
    expect((await confirm(Array.from({ length: 600 }, (_, i) => row(`m${i}`)))).created).toBe(600)
    expect((await undo()).removed).toBe(600)
  }, 60_000)
  it('sin filas válidas no queda registro; más de 1.000 se rechaza', async () => {
    await expect(confirm([row('E1')])).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await db.collection('organizations/orgA/imports').get()).size).toBe(0)
    await expect(dry(Array.from({ length: 1001 }, (_, i) => row(`m${i}`)))).rejects.toMatchObject({ code: 'invalid-argument' })
  })
})

describe('importar sobre un eliminado', () => {
  it('rechaza serial o placa de un extintor eliminado', async () => {
    await db.doc('organizations/orgA/extinguishers/ido').set({ serial: 'IDO-1', placa: 'P-9', deleted: true })
    const r = await dry([row('ido 1'), row('z', { placa: 'p9' })])
    expect(r.errors.map(e => e.message)).toEqual([
      'Existe un extintor eliminado con este serial; pide al admin que lo restaure',
      'Existe un extintor eliminado con esta placa; pide al admin que lo restaure',
    ])
  })
})

describe('undoImport', () => {
  beforeEach(() => confirm([row('a-1'), row('a-2', { zone: 'Bodega' }), row('a-3', { zone: 'Cocina' })]))

  it('borra solo lo de ese importId y conserva las zonas en uso', async () => {
    await db.doc('organizations/orgA/extinguishers/manual').set({ serial: 'M', siteId: 'principal', zone: 'Bodega' })
    expect(await undo()).toEqual({ importId: ID, removed: 3 })
    const log = (await db.collection(`organizations/orgA/extinguishers/${ID}_0/changes`).get()).docs.map(d => d.data())
    expect(log.map(c => c.byName).sort()).toEqual(['Sistema: deshacer importación', 'Sistema: importación'])
    expect((await exts()).map(e => e.id).sort()).toEqual(['e1', 'manual'])
    expect((await read('organizations/orgA/sites/principal')).zones).toEqual(['Torre', 'Bodega'])
    expect((await read(`organizations/orgA/imports/${ID}`)).status).toBe('undone')
    await expect(undo()).rejects.toMatchObject({ code: 'failed-precondition' })
    expect(await read('organizations/orgA/reports/r1')).toEqual(report)
  })
  it.each([
    ['un informe', 'reports/r2', (id) => ({ createdAt: Timestamp.fromMillis(Date.now() + 1000), items: [{ extinguisherId: id }] })],
    ['un informe (omitido)', 'reports/r2', () => ({ createdAt: Timestamp.fromMillis(Date.now() + 1000), items: [], omitidos: [{ serial: 'A-1' }] })],
    ['una inspección en borrador', 'drafts/u1', (id) => ({ inspected: [{ extinguisherId: id }] })],
  ])('no borra nada si hay %s', async (_, path, make) => {
    await db.doc(`organizations/orgA/${path}`).set(make(`${ID}_0`))
    await expect(undo()).rejects.toMatchObject({ code: 'failed-precondition', message: expect.stringContaining('No se borró nada') })
    expect((await exts()).filter(e => e.importId === ID)).toHaveLength(3)
  })
  it('no funciona después de 72 horas', async () => {
    await db.doc(`organizations/orgA/imports/${ID}`).update({ createdAt: Timestamp.fromMillis(Date.now() - 73 * 3_600_000) })
    await expect(undo()).rejects.toMatchObject({ message: expect.stringContaining('72 horas') })
    expect((await exts()).filter(e => e.importId === ID)).toHaveLength(3)
  })
  it('mismos permisos que importar', async () => {
    for (const uid of [U.inspA, U.adminB]) await expect(undo(uid)).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await undo(U.sa)).removed).toBe(3)
  })
})

describe('reglas de imports', () => {
  const as = (uid) => env.authenticatedContext(uid).firestore()
  const path = `organizations/orgA/imports/${ID}`
  beforeEach(() => db.doc(path).set({ status: 'done' }))
  it('leen el admin de la organización y el superadmin, nadie más', async () => {
    for (const uid of [U.adminA, U.sa]) await assertSucceeds(getDoc(doc(as(uid), path)))
    for (const uid of [U.inspA, U.adminB]) await assertFails(getDoc(doc(as(uid), path)))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)))
  })
  it('nadie escribe desde el cliente', async () => {
    for (const uid of [U.adminA, U.sa, U.inspA]) {
      await assertFails(setDoc(doc(as(uid), path), { status: 'undone' }))
      await assertFails(deleteDoc(doc(as(uid), path)))
      await assertFails(setDoc(doc(as(uid), 'organizations/orgA/imports/otro'), { status: 'done' }))
    }
  })
})
