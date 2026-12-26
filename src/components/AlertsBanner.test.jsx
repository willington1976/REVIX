// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { mount, cleanup, click } from '../test/dom'

let docs = []
vi.mock('firebase/firestore', () => ({ getDocs: vi.fn(async () => ({ docs: docs.map(d => ({ id: d.id, data: () => d })) })) }))
vi.mock('../lib/paths', () => ({ extinguishersCol: vi.fn() }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ orgId: 'EYP', orgName: 'Aeropuerto El Alcaraván' }) }))
globalThis.Notification = { permission: 'denied' }

const { default: AlertsBanner } = await import('./AlertsBanner')
afterEach(cleanup)

const open = async () => {
  const el = await mount(<MemoryRouter><AlertsBanner /></MemoryRouter>)
  await click(el.querySelector('button'))
  return el
}

describe('AlertsBanner sin ids internos', () => {
  it('muestra la placa (o el serial), la zona y el nombre de la organización', async () => {
    docs = [
      { id: 'k3J9abcDEF', serial: 'S-1', placa: 'Y-7', zone: 'Plataforma', expiryDate: '2020-01-01' },
      { id: 'zz81QWERTY', serial: 'S-2', zone: 'Torre', expiryDate: '2020-01-01' },
    ]
    const text = (await open()).textContent
    for (const s of ['Y-7', 'S-2', 'Plataforma', 'Aeropuerto El Alcaraván']) expect(text).toContain(s)
    for (const s of ['EYP', 'k3J9abcDEF', 'zz81QWERTY']) expect(text).not.toContain(s)
  })
})
