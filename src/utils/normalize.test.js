import { describe, it, expect } from 'vitest'
import { code, email, freeText, matchKey, nit, properName, titleName } from './normalize'

describe('normalización por tipo de dato', () => {
  it('nombre de persona', () => {
    expect(titleName('willington peña montenegro')).toBe('Willington Peña Montenegro')
    expect(titleName('  ana   DE LA cruz ')).toBe('Ana de la Cruz')
  })
  it('código: placa, serial y OACI', () => {
    expect(code(' y-01 ')).toBe('Y-01')
    expect(code('skyp')).toBe('SKYP')
    expect(code('ext   001')).toBe('EXT 001')
    expect(code(undefined)).toBe('')
  })
  it('NIT', () => {
    expect(nit(' 900.123.456 - 7 ')).toBe('900.123.456-7')
    expect(nit('900123456-k')).toBe('900123456-K')
  })
  it('correo', () => {
    expect(email(' Willington.Pena@Aerocivil.gov.co ')).toBe('willington.pena@aerocivil.gov.co')
  })
  it('texto libre', () => {
    expect(freeText('falta señalización CCTV')).toBe('Falta señalización CCTV')
    expect(freeText('  ¿quién   revisó el SEI?  ')).toBe('¿Quién revisó el SEI?')
    expect(freeText('5 extintores sin sello')).toBe('5 extintores sin sello')
    expect(freeText(' sin sello \n  manguera  rota ')).toBe('Sin sello\nmanguera rota')
  })
  it('nombre de organización, sede o zona', () => {
    expect(properName('  aeropuerto   El Alcaraván ')).toBe('Aeropuerto El Alcaraván')
  })
  it('la clave de comparación ignora mayúsculas, tildes, espacios y guiones', () => {
    expect(['y-01', 'Y-01', 'Y 01', ' y01 '].map(matchKey)).toEqual(['y01', 'y01', 'y01', 'y01'])
    expect(matchKey('Área  Pública')).toBe(matchKey('area publica'))
    expect(matchKey('Y-01')).not.toBe(matchKey('Y-10'))
  })
})
