import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { saveInspection, loadInspection, clearInspection, inspectionKey } from './inspectionStore'

const state = () => ({
  sessionDate: '2026-12-25', startTime: '08:00', siteId: 's1',
  inspected: [{ extinguisherId: 'e1', serial: 'A-1', result: 'ok', photo: new Blob(['x'], { type: 'image/jpeg' }) }],
})

describe('inspectionStore', () => {
  it('usa la clave inspection:{orgId}:{uid}', () => {
    expect(inspectionKey('orgA', 'u1')).toBe('inspection:orgA:u1')
  })

  it('una "recarga" (leer de nuevo) conserva los extintores ya revisados y sus fotos', async () => {
    await saveInspection('orgA', 'u1', state())
    const back = await loadInspection('orgA', 'u1')
    expect(back.inspected).toHaveLength(1)
    expect(back.inspected[0].serial).toBe('A-1')
    expect(back.inspected[0].photo.size).toBe(1)
    expect(back.siteId).toBe('s1')
  })

  it('cada usuario/empresa tiene su propia copia', async () => {
    await saveInspection('orgA', 'u1', state())
    expect(await loadInspection('orgA', 'u2')).toBeUndefined()
    expect(await loadInspection('orgB', 'u1')).toBeUndefined()
  })

  it('se borra al finalizar o guardar la sesión', async () => {
    await saveInspection('orgA', 'u1', state())
    await clearInspection('orgA', 'u1')
    expect(await loadInspection('orgA', 'u1')).toBeUndefined()
  })
})
