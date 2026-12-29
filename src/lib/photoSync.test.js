// La URL de la foto se guarda en el extintor con su registro de cambio.
import { it, expect, vi } from 'vitest'

let queued
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytes: vi.fn(), getDownloadURL: vi.fn() }))
vi.mock('firebase/firestore', () => ({
  doc: (_db, path) => path,
  getDoc: vi.fn(async (ref) => ({ exists: () => true, data: () => (ref === 'users/u' ? { name: 'Ana' } : { serial: 'E1' }) })),
}))
vi.mock('../firebase', () => ({ db: {}, storage: {} }))
vi.mock('./paths', () => ({ userDoc: (id) => `users/${id}` }))
vi.mock('./photoQueue', () => ({ processQueue: async (q) => { queued = q }, retryPhoto: vi.fn() }))
vi.mock('./extinguisherWrite', () => ({ writeExtinguisher: vi.fn() }))
const { writeExtinguisher } = await import('./extinguisherWrite')
const { syncPhotos } = await import('./photoSync')

it('foto de extintor: escribe con registro; foto de inspección: no escribe', async () => {
  await syncPhotos('u')
  await queued.applyUrl({ target: null }, 'https://x/a.jpg')
  expect(writeExtinguisher).not.toHaveBeenCalled()
  await queued.applyUrl({ target: { docPath: 'organizations/o/extinguishers/e1', field: 'photoClose' } }, 'https://x/a.jpg')
  expect(writeExtinguisher).toHaveBeenCalledWith('organizations/o/extinguishers/e1', 'update', { serial: 'E1' }, { photoClose: 'https://x/a.jpg' }, { uid: 'u', name: 'Ana' })
})
