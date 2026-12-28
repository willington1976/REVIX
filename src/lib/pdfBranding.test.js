import { describe, it, expect, vi } from 'vitest'

vi.mock('firebase/firestore', () => ({}))
vi.mock('firebase/storage', () => ({}))
vi.mock('./paths', () => ({}))
vi.mock('../utils/branding', () => ({ loadOrgBranding: async () => ({ logo: null }) }))
const { pdfBranding } = await import('./templates')

describe('PDF sin conexión', () => {
  it('sin el logo oficial guardado no se genera; con conexión o sin logo propio, sigue igual', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    await expect(pdfBranding({ logoUrl: 'x' })).rejects.toThrow('cuando vuelva la conexión')
    await expect(pdfBranding({})).resolves.toEqual({ logo: null })
    vi.stubGlobal('navigator', { onLine: true })
    await expect(pdfBranding({ logoUrl: 'x' })).resolves.toEqual({ logo: null })
    vi.unstubAllGlobals()
  })
})
