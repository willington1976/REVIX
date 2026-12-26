import { describe, it, expect, vi } from 'vitest'
import { shouldShowUpdate, setUpdateAvailable, getNeedRefresh, applyNow, subscribe } from './pwaUpdate'

describe('aviso de versión nueva', () => {
  it('no aparece durante la inspección y sí al salir del flujo', () => {
    expect(shouldShowUpdate(true, '/inspect')).toBe(false)
    expect(shouldShowUpdate(true, '/')).toBe(true)
    expect(shouldShowUpdate(true, '/reports')).toBe(true)
  })
  it('sin versión nueva no aparece', () => {
    expect(shouldShowUpdate(false, '/')).toBe(false)
  })
  it('solo actualiza cuando el usuario pulsa Actualizar (applyNow)', () => {
    const apply = vi.fn(), seen = vi.fn()
    subscribe(seen)
    setUpdateAvailable(apply)
    expect(getNeedRefresh()).toBe(true)
    expect(seen).toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
    applyNow()
    expect(apply).toHaveBeenCalledOnce()
  })
})
