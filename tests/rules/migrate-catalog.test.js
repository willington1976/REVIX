// migrateCatalog (functions/migrateCatalog.js) contra el emulador de Firestore: npm run test:rules
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { createEnv, seed, U, PROJECT_ID } from './setup.js'
import { syncShared } from '../../scripts/sync-functions-shared.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
let env, app, db, core
beforeAll(async () => {
  syncShared()
  ;({ migrateCatalogCore: core } = await import('../../functions/migrateCatalog.js'))
  env = await createEnv(); app = initializeApp({ projectId: PROJECT_ID }, 'catalog-test'); db = getFirestore(app)
})
afterAll(async () => { await env.cleanup(); await deleteApp(app) })

const run = (uid, data) => core({ db, caller: uid ? { uid } : undefined, data })
const read = async (path) => (await db.doc(path).get()).data()
// Lo que no se puede tocar, con los mismos textos viejos dentro.
const untouched = {
  'organizations/orgA/reports/r1': { items: [{ type: 'PQS', homolograma: 'sin_homolograma' }] },
  'organizations/orgA/drafts/u1': { inspected: [{ type: 'CO2' }] },
  'formatTemplates/t1': { name: 'PQS', type: 'PQS' },
}
const OLD = {
  e1: { type: 'PQS (Polvo Químico Seco)', capacityUnit: 'Lbs', hydroIntervalYears: '12', homolograma: 'sin_homolograma' },
  e2: { type: 'Agua', capacityUnit: 'l', hydroIntervalYears: 5, homolograma: 'vencido' },
  e3: { type: 'Halón 1301', capacityUnit: 'oz', hydroIntervalYears: 40, homolograma: '' },
  e4: { type: 'Solkaflam 123', capacityUnit: 'g' },
  e5: { type: 'co2', capacityUnit: 'kg', hydroIntervalYears: 'no_aplica', homolograma: 'vigente' },
}
const paths = Object.keys(OLD).map(id => `organizations/orgA/extinguishers/${id}`)
const snapshot = () => Promise.all([...paths, ...Object.keys(untouched), `users/${U.inspA}`].map(read))

beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  for (const [id, data] of Object.entries(OLD)) await db.doc(`organizations/orgA/extinguishers/${id}`).set({ serial: id, ...data })
  for (const [path, data] of Object.entries(untouched)) await db.doc(path).set(data)
})

describe('migrateCatalog', () => {
  it('solo el superadmin activo: ni admin, ni inspector, ni sin sesión', async () => {
    const before = await snapshot()
    for (const uid of [U.adminA, U.inspA, U.saOff]) await expect(run(uid, { apply: true })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(run(null, { apply: true })).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(await snapshot()).toEqual(before)
  })
  it('la simulación (por defecto) propone, reporta lo desconocido y no escribe', async () => {
    const before = await snapshot()
    const { applied, changes, unknown } = await run(U.sa, {})
    expect(applied).toBe(false)
    expect(changes).toContainEqual(expect.objectContaining({ label: 'e1', field: 'type', from: 'PQS (Polvo Químico Seco)', to: 'pqs_abc' }))
    expect(unknown.filter(u => u.label === 'e3').map(u => u.field).sort()).toEqual(['capacityUnit', 'hydroIntervalYears', 'type'])
    expect(await snapshot()).toEqual(before)
  })
  it('aplicar convierte; lo desconocido, los informes, borradores, plantillas y usuarios no cambian', async () => {
    const before = await snapshot()
    await run(U.sa, { apply: true })
    const e1 = await read(paths[0])
    expect(await read(`${paths[0]}/changes/${e1.lastChangeId}`)).toMatchObject({
      action: 'update', by: U.sa, byName: 'Sistema: actualización del catálogo', changes: { capacityUnit: { from: 'Lbs', to: 'lb' } } })
    expect(await read(paths[0])).toMatchObject({ type: 'pqs_abc', capacityUnit: 'lb', hydroIntervalYears: 12, homolograma: 'sin_holograma' })
    expect(await read(paths[1])).toMatchObject({ type: 'agua', capacityUnit: 'L', hydroIntervalYears: 5, homolograma: 'vencida' })
    expect(await read(paths[2])).toEqual({ serial: 'e3', ...OLD.e3 })
    expect(await read(paths[3])).toEqual({ serial: 'e4', type: 'solkaflam', capacityUnit: 'g', lastChangeId: expect.any(String) })
    expect((await snapshot()).slice(paths.length)).toEqual(before.slice(paths.length))
    expect((await run(U.sa, {})).changes).toEqual([])
  })
})
