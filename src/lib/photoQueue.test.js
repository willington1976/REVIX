import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import {
  enqueuePhoto, listPhotos, pendingSummary, processQueue, retryPhoto, removePhoto,
  fitWithin, subscribe, MAX_ATTEMPTS, MAX_BYTES,
} from './photoQueue'

const blob = (n = 10) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' })
const entry = (over = {}) => ({ uid: 'u1', orgId: 'orgA', blob: blob(), storagePath: 'organizations/orgA/inspections/a.jpg', ...over })

beforeEach(async () => {
  for (const e of await listPhotos()) await removePhoto(e.id)
})

describe('photoQueue', () => {
  it('encola y lista en orden de creación', async () => {
    const a = await enqueuePhoto(entry({ storagePath: 'p/a' }))
    await new Promise(r => setTimeout(r, 2))
    const b = await enqueuePhoto(entry({ storagePath: 'p/b' }))
    expect((await listPhotos()).map(e => e.id)).toEqual([a, b])
    expect(await pendingSummary('u1')).toMatchObject({ pending: 2, errors: 0 })
  })

  it('rechaza fotos de más de 5 MB', async () => {
    await expect(enqueuePhoto(entry({ blob: blob(MAX_BYTES + 1) }))).rejects.toThrow(/5 MB/)
  })

  it('sube en orden, aplica la URL y vacía la cola', async () => {
    await enqueuePhoto(entry({ storagePath: 'p/1', target: { docPath: 'd/1', field: 'photoClose' } }))
    await new Promise(r => setTimeout(r, 2))
    await enqueuePhoto(entry({ storagePath: 'p/2', target: { docPath: 'd/2', field: 'photoContext' } }))
    const order = [], applied = []
    const res = await processQueue({
      uid: 'u1',
      upload: async e => { order.push(e.storagePath); return `https://x/${e.storagePath}` },
      applyUrl: async (e, url) => { applied.push([e.target.docPath, e.target.field, url]) },
    })
    expect(res).toMatchObject({ done: 2, failed: 0 })
    expect(order).toEqual(['p/1', 'p/2'])
    expect(applied).toEqual([['d/1', 'photoClose', 'https://x/p/1'], ['d/2', 'photoContext', 'https://x/p/2']])
    expect(await listPhotos()).toHaveLength(0)
  })

  it('no sube fotos de otro usuario', async () => {
    await enqueuePhoto(entry({ uid: 'otro' }))
    const res = await processQueue({ uid: 'u1', upload: async () => 'url' })
    expect(res.done).toBe(0)
    expect(await listPhotos()).toHaveLength(1)
  })

  it('sin conexión no intenta subir ni cuenta intentos', async () => {
    await enqueuePhoto(entry())
    let called = 0
    await processQueue({ uid: 'u1', upload: async () => { called++; return 'u' }, isOnline: () => false })
    expect(called).toBe(0)
    expect((await listPhotos())[0].attempts).toBe(0)
  })

  it('si se cae la conexión durante la subida, el intento no cuenta', async () => {
    await enqueuePhoto(entry())
    let online = true
    await processQueue({ uid: 'u1', upload: async () => { online = false; throw new Error('network') }, isOnline: () => online })
    const [e] = await listPhotos()
    expect(e.attempts).toBe(0)
    expect(e.status).toBe('pending')
  })

  it('tras 3 fallos con conexión queda en error, visible y con reintento', async () => {
    const id = await enqueuePhoto(entry())
    const failing = { uid: 'u1', upload: async () => { throw new Error('boom') } }
    for (let i = 0; i < MAX_ATTEMPTS; i++) await processQueue(failing)
    let [e] = await listPhotos()
    expect(e).toMatchObject({ id, status: 'error', attempts: MAX_ATTEMPTS, lastError: 'boom' })
    expect(await pendingSummary('u1')).toMatchObject({ pending: 0, errors: 1 })

    // una foto en error no se reintenta sola
    let called = 0
    await processQueue({ uid: 'u1', upload: async () => { called++; return 'u' } })
    expect(called).toBe(0)

    // reintento manual
    await retryPhoto(id)
    ;[e] = await listPhotos()
    expect(e).toMatchObject({ status: 'pending', attempts: 0 })
    const res = await processQueue({ uid: 'u1', upload: async () => 'https://ok' })
    expect(res.done).toBe(1)
    expect(await listPhotos()).toHaveLength(0)
  })

  it('un fallo de una foto no pierde las demás', async () => {
    await enqueuePhoto(entry({ storagePath: 'p/mala' }))
    await new Promise(r => setTimeout(r, 2))
    await enqueuePhoto(entry({ storagePath: 'p/buena' }))
    const res = await processQueue({
      uid: 'u1', upload: async e => { if (e.storagePath === 'p/mala') throw new Error('x'); return 'url' },
    })
    expect(res).toMatchObject({ done: 1, failed: 1 })
    expect((await listPhotos()).map(e => e.storagePath)).toEqual(['p/mala'])
  })

  it('si falla applyUrl la foto se conserva para reintentar', async () => {
    await enqueuePhoto(entry({ target: { docPath: 'd', field: 'f' } }))
    await processQueue({ uid: 'u1', upload: async () => 'url', applyUrl: async () => { throw new Error('perm') } })
    expect(await listPhotos()).toHaveLength(1)
  })

  it('avisa a los observadores', async () => {
    let n = 0
    const off = subscribe(() => n++)
    await enqueuePhoto(entry())
    off()
    expect(n).toBeGreaterThan(0)
  })
})

describe('fitWithin', () => {
  it('limita el lado mayor a 1600 px sin ampliar', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})
