// Informe emitido sin conexión, contra el emulador: queda en cola y sube una sola vez.
import { it, expect, beforeAll, afterAll } from 'vitest'
import { collection, doc, setDoc, getDoc, getDocs, disableNetwork, enableNetwork, waitForPendingWrites, serverTimestamp } from 'firebase/firestore'
import { createEnv, seed, U } from './setup.js'

let env
beforeAll(async () => { env = await createEnv(); await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env.cleanup() })

it('informe cerrado sin conexión: en cola, y al reconectar hay uno solo', async () => {
  const db = env.authenticatedContext(U.inspA).firestore()
  const reports = collection(db, 'organizations/orgA/reports')
  const before = (await getDocs(reports)).size
  await disableNetwork(db)
  const ref = doc(reports)
  const sent = setDoc(ref, { inspectorUid: U.inspA, date: '2026-01-02', createdAt: serverTimestamp() })
  expect((await getDoc(ref)).metadata.hasPendingWrites).toBe(true) // lo que usa loadPending
  await enableNetwork(db)
  await sent
  await waitForPendingWrites(db)
  expect((await getDocs(reports)).size).toBe(before + 1)
})
