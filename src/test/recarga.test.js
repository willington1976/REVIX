import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { expiryChecks } from '../utils/expiry'

describe('"Recarga" en pantalla', () => {
  it('el control de expiryDate se etiqueta Recarga', () => {
    expect(expiryChecks({ expiryDate: '2030-01-01' })[0]).toMatchObject({ label: 'Recarga', short: 'Recarga' })
  })
  it('ficha, registro e inspección usan la etiqueta', () => {
    const read = (f) => readFileSync(`src/pages/${f}.jsx`, 'utf8')
    expect(read('ExtinguisherForm')).toContain('label="Próxima recarga (vence)" value={form.expiryDate}')
    expect(read('ExtinguisherDetail')).toContain('label="Próxima recarga (vence)" value={form.expiryDate}')
    expect(read('ExtinguisherDetail')).toContain("l:'Próxima recarga (vence)'")
    expect(read('ExtinguisherList')).toContain("'Próx. recarga'")
    expect(read('InspectSession')).toContain('>Recarga</p>')
  })
})
