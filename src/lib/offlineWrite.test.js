import { describe, it, expect, vi } from 'vitest'
import { commit, OFFLINE_MESSAGE } from './offlineWrite'

describe('commit', () => {
  it('online: espera al servidor y no avisa', async () => {
    const notify = vi.fn()
    expect(await commit(Promise.resolve(), { notify })).toBe('synced')
    expect(notify).not.toHaveBeenCalled()
  })
  it('sin conexión: no espera al servidor y avisa', async () => {
    const notify = vi.fn()
    const never = new Promise(() => {})
    expect(await commit(never, { isOnline: () => false, notify })).toBe('queued')
    expect(notify).toHaveBeenCalledWith(OFFLINE_MESSAGE)
  })
  it('red mala: tras el tiempo de espera deja la escritura en cola', async () => {
    const notify = vi.fn()
    expect(await commit(new Promise(() => {}), { timeoutMs: 10, notify })).toBe('queued')
    expect(notify).toHaveBeenCalledWith(OFFLINE_MESSAGE)
  })
  it('online: un rechazo del servidor (permisos) se propaga', async () => {
    await expect(commit(Promise.reject(new Error('permission-denied')), { notify: vi.fn() })).rejects.toThrow('permission-denied')
  })
  it('sin conexión: un rechazo posterior no rompe la app', async () => {
    const out = await commit(Promise.reject(new Error('x')), { isOnline: () => false, notify: vi.fn() })
    expect(out).toBe('queued')
  })
})

describe('commit: estado honesto (hasPendingWrites)', () => {
  const later = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b }); return { p, ok, no } }

  it('sin conexión avisa "Pendiente de sincronizar" (nunca "Guardado") y pasa a "Guardado" cuando el servidor confirma', async () => {
    const notify = vi.fn(); let pushPending
    const stop = vi.fn()
    const watch = (_ref, cb) => { pushPending = cb; return stop }
    const w = later()
    expect(await commit(w.p, { isOnline: () => false, notify, ref: {}, watch })).toBe('queued')
    expect(OFFLINE_MESSAGE).toMatch(/Pendiente de sincronizar/)
    expect(notify).toHaveBeenLastCalledWith(OFFLINE_MESSAGE)
    pushPending(true)                       // sigue pendiente
    expect(notify).toHaveBeenCalledTimes(1)
    pushPending(false)                      // el servidor confirmó
    expect(notify).toHaveBeenLastCalledWith('Guardado')
    expect(stop).toHaveBeenCalled()
    w.ok()                                  // la promesa también resuelve: no repite el aviso
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(2)
  })
  it('si el servidor rechaza la escritura pendiente, se muestra el error y no se da por guardada', async () => {
    const notify = vi.fn(), onSynced = vi.fn(); const w = later()
    await commit(w.p, { isOnline: () => false, notify, onSynced })
    w.no(new Error('Missing or insufficient permissions. [permission-denied/write]'))
    await new Promise(r => setTimeout(r, 0))
    expect(notify).toHaveBeenLastCalledWith('No se pudo guardar: Missing or insufficient permissions.', expect.anything())
    expect(notify).not.toHaveBeenCalledWith('Guardado')
    expect(onSynced).not.toHaveBeenCalled()
  })
  it('onSynced se llama solo al confirmar el servidor', async () => {
    const onSynced = vi.fn(); const w = later()
    await commit(w.p, { isOnline: () => false, notify: vi.fn(), onSynced })
    expect(onSynced).not.toHaveBeenCalled()
    w.ok(); await new Promise(r => setTimeout(r, 0))
    expect(onSynced).toHaveBeenCalledOnce()
  })
})
