import { describe, it, expect } from 'vitest'
import { encodeQRPayload, decodeQRPayload } from './qrHelpers'

describe('qrHelpers', () => {
  it('codifica con el prefijo REVIX', () => {
    expect(encodeQRPayload('acme', 'ext123')).toBe('REVIX:acme:ext123')
  })
  it('decodifica el formato nuevo (ida y vuelta)', () => {
    expect(decodeQRPayload(encodeQRPayload('acme', 'ext123'))).toEqual({ orgId: 'acme', extinguisherId: 'ext123' })
  })
  it('decodifica el formato anterior ARFF', () => {
    expect(decodeQRPayload('ARFF:EYP:abc999')).toEqual({ orgId: 'EYP', extinguisherId: 'abc999' })
  })
  it('rechaza valores inválidos', () => {
    for (const bad of [null, undefined, '', 'hola', 'OTRO:a:b', 'REVIX:solo', 'REVIX:a:b:c', 'REVIX::b', 42]) {
      expect(decodeQRPayload(bad)).toBeNull()
    }
  })
})
