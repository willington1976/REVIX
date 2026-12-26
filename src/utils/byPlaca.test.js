import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { byPlaca } from './byPlaca'

describe('orden por placa', () => {
  it('natural, con el serial cuando no hay placa', () => {
    const list = [{ placa: 'Y-100' }, { serial: 'Y-10' }, { placa: 'Y-99' }, { placa: '', serial: 'Y-2' }, { placa: 'Y-1', serial: 'Z' }]
    expect(list.sort(byPlaca).map(e => e.placa || e.serial)).toEqual(['Y-1', 'Y-2', 'Y-10', 'Y-99', 'Y-100'])
  })
  it('la inspección usa el mismo orden', () => {
    expect(readFileSync('src/pages/InspectSession.jsx', 'utf8')).toContain('rawExt.filter(sel.matches).sort(byPlaca)')
  })
})
