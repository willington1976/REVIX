// normalizeOrgData (functions/normalizeData.js) contra el emulador de Firestore: npm run test:rules
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { createEnv, seed, U, PROJECT_ID } from './setup.js'
import { syncShared } from '../../scripts/sync-functions-shared.mjs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
let env, app, db, core
beforeAll(async () => {
  syncShared()
  ;({ normalizeOrgDataCore: core } = await import('../../functions/normalizeData.js'))
  env = await createEnv(); app = initializeApp({ projectId: PROJECT_ID }, 'normalize-test'); db = getFirestore(app)
})
afterAll(async () => { await env.cleanup(); await deleteApp(app) })

const run = (uid, data) => core({ db, caller: uid ? { uid } : undefined, data })
const read = async (path) => (await db.doc(path).get()).data()
const report = { inspectorName: 'juan pérez', items: [{ serial: 'y-01' }] }
const template = { name: ' formato   oficial ', signatureLabels: { inspector: 'bombero' } }

beforeEach(async () => {
  await env.clearFirestore(); await seed(env)
  await db.doc(`users/${U.inspA}`).update({ name: 'willington  peña montenegro', email: 'W@x.co' })
  await db.doc('organizations/orgA').update({ stationLeader: 'ana DE LA cruz', icaoCode: 'skyp', nit: ' 900.1 -2' })
  await db.doc('organizations/orgA/sites/principal').set({ name: 'sede  principal', address: 'calle 1', active: true, zones: ['torre', ' grupo SEI '] })
  await db.doc('organizations/orgA/extinguishers/e1').set({ serial: ' y-01 ', placa: 'p1', zone: 'torre', exactLocation: 'cuarto CCTV' })
  await db.doc('organizations/orgA/extinguishers/e2').set({ serial: 'Y 01', placa: 'P2' })
  await db.doc('organizations/orgA/extinguishers/e3').set({ serial: 'z-9', capacity: '5' })
  await db.doc('organizations/orgA/reports/r1').set(report)
  await db.doc('formatTemplates/t1').set(template)
})

const snapshot = () => Promise.all([`users/${U.inspA}`, 'organizations/orgA', 'organizations/orgA/sites/principal',
  ...['e1', 'e2', 'e3'].map(e => `organizations/orgA/extinguishers/${e}`)].map(read))

describe('normalizeOrgData', () => {
  it('solo el superadmin activo: ni admin, ni inspector, ni sin sesión', async () => {
    for (const uid of [U.adminA, U.inspA, U.saOff]) await expect(run(uid, { apply: true })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(run(null, { apply: true })).rejects.toMatchObject({ code: 'unauthenticated' })
  })
  it('la simulación (por defecto) propone y no escribe', async () => {
    const before = await snapshot()
    const { applied, changes } = await run(U.sa, {})
    expect(applied).toBe(false)
    expect(changes).toContainEqual(expect.objectContaining({ orgName: 'Org A', collection: 'users', field: 'name', from: 'willington  peña montenegro', to: 'Willington Peña Montenegro' }))
    expect(changes).toContainEqual(expect.objectContaining({ collection: 'sites', field: 'zones', to: 'Torre · Grupo SEI' }))
    expect(await snapshot()).toEqual(before)
  })
  it('aplicar escribe; informes y plantillas no cambian', async () => {
    await run(U.sa, { apply: true })
    const [user, org, site, e1, , e3] = await snapshot()
    expect(user.name).toBe('Willington Peña Montenegro')
    expect(user.email).toBe('W@x.co') // de los perfiles, solo el nombre
    expect(org).toMatchObject({ stationLeader: 'Ana de la Cruz', icaoCode: 'SKYP', nit: '900.1-2', name: 'Org A' })
    expect(site).toMatchObject({ name: 'Sede principal', address: 'Calle 1', zones: ['Torre', 'Grupo SEI'] })
    expect(e1).toMatchObject({ placa: 'P1', zone: 'Torre', exactLocation: 'Cuarto CCTV' })
    expect(await read(`organizations/orgA/extinguishers/e1/changes/${e1.lastChangeId}`)).toMatchObject({
      action: 'update', by: U.sa, byName: 'Sistema: normalización', changes: { placa: { from: 'p1', to: 'P1' } } })
    expect(e3).toEqual({ serial: 'Z-9', capacity: '5', lastChangeId: expect.any(String) })
    expect(await read('organizations/orgA/reports/r1')).toEqual(report)
    expect(await read('formatTemplates/t1')).toEqual(template)
    expect((await run(U.sa, {})).changes).toEqual([])
  })
  it('el serial que quedaría repetido se reporta y no se aplica', async () => {
    const { conflicts } = await run(U.sa, { apply: true })
    expect(conflicts).toEqual([expect.objectContaining({ field: 'serial', from: ' y-01 ', to: 'Y-01', reason: expect.stringContaining('mismo serial') })])
    expect((await read('organizations/orgA/extinguishers/e1')).serial).toBe(' y-01 ')
  })
  it('el mismo serial en otra organización no es conflicto', async () => {
    await db.doc('organizations/orgB/extinguishers/e1').set({ serial: 'z-9' })
    await run(U.sa, { apply: true })
    expect((await read('organizations/orgB/extinguishers/e1')).serial).toBe('Z-9')
  })
})
