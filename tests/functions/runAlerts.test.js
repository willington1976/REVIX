import { describe, it, expect, vi, beforeAll } from 'vitest'
import { syncShared } from '../../scripts/sync-functions-shared.mjs'

let runExpiryAlerts
beforeAll(async () => { syncShared(); ({ runExpiryAlerts } = await import('../../functions/runAlerts.js')) })

const org = (id, extinguishers, fail = false) => ({
  id, data: () => ({ name: `Org ${id}`, active: true }),
  ref: { collection: () => ({ get: async () => { if (fail) throw new Error('boom'); return { docs: extinguishers.map(e => ({ data: () => e })) } } }) },
})
const makeDb = (orgs) => ({ collection: (n) => ({ get: async () => n === 'organizations' ? { docs: orgs } : { docs: [] } }) })

describe('runExpiryAlerts: una organización con error no detiene a las demás', () => {
  it('registra el error con el orgId, sigue con las demás y resume al final', async () => {
    const logError = vi.fn(), log = vi.fn()
    const db = makeDb([org('A', [{ serial: 'x', type: 'CO2', expiryDate: '2020-01-01' }]), org('B', [], true), org('C', [])])
    const summary = await runExpiryAlerts({ db, messaging: { send: vi.fn() }, log, logError, now: new Date('2026-06-01') })
    expect(summary.orgsFailed).toEqual(['B'])
    expect(summary.orgsProcessed).toBe(3)            // C se procesó después del fallo de B
    expect(summary.orgs.map(o => o.orgId)).toEqual(['A', 'C'])
    expect(logError.mock.calls.some(c => String(c[0]).includes('B'))).toBe(true)
    expect(log.mock.calls.at(-1)[0]).toMatch(/1 con error \(B\)/)
  })
})
