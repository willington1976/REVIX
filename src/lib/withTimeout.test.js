import { describe, it, expect, vi } from 'vitest'
import { withTimeout } from './withTimeout'

describe('withTimeout', () => {
  it('rechaza si la promesa no termina a tiempo (15 s)', async () => {
    vi.useFakeTimers()
    const p = withTimeout(new Promise(() => {}), 15000, 'tarda')
    const assertion = expect(p).rejects.toThrow('tarda')
    await vi.advanceTimersByTimeAsync(15000)
    await assertion
    vi.useRealTimers()
  })
  it('devuelve el valor si llega a tiempo', async () => {
    await expect(withTimeout(Promise.resolve(7), 15000)).resolves.toBe(7)
  })
})
