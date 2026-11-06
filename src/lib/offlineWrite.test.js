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
