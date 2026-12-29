import { describe, it, expect } from 'vitest'
import {
  AGENTS, HOMOLOGATION, HYDRO, UNITS, agentLabel, agentSearchTexts, agentState, agentValue, findAgent,
  findHomologation, findUnit, hydroState, hydroValue, parseHydro, suggestedHydroYears,
} from './catalog'
import { hydroExpiryDate, expiryChecks, alertChecks } from './expiry'
import { matchKey } from './normalize'

describe('catálogo', () => {
  it.each(Object.entries({ AGENTS, UNITS, HYDRO, HOMOLOGATION }))('%s: cada valor tiene code, label, pdf y excel; códigos únicos', (_, list) => {
    for (const e of list) {
      expect(e.code).toBeTruthy()
      for (const k of ['label', 'excel']) expect(e[k], `${e.code}.${k}`).toBeTruthy()
      expect(typeof e.pdf).toBe('string') // vacío solo en sin_holograma: la celda queda en blanco
    }
    expect(new Set(list.map(e => e.code)).size).toBe(list.length)
    expect(new Set(list.map(e => matchKey(e.excel))).size).toBe(list.length)
  })
  it('cada agente se reconoce por su code, label y excel', () => {
    for (const a of AGENTS) for (const t of [a.code, a.label, a.excel]) expect([t, findAgent(t)?.code]).toEqual([t, a.code])
  })
  it('reconoce los textos viejos', () => {
    const agents = { 'PQS': 'pqs_abc', 'PQS (Polvo Químico Seco)': 'pqs_abc', 'pqs  (polvo quimico seco)': 'pqs_abc', CO2: 'co2', Agua: 'agua', 'Espuma AFFF': 'afff', Espuma: 'afff', Solkaflam: 'solkaflam', Halotron: 'halotron', 'Clase D': 'polvo_d' }
    for (const [from, to] of Object.entries(agents)) expect([from, findAgent(from)?.code]).toEqual([from, to])
    for (const from of ['Halón 1301', 'Agua nebulizada', '', undefined]) expect(findAgent(from)).toBeUndefined()
    for (const from of ['sin_homolograma', 'Sin homologograma']) expect(findHomologation(from).code).toBe('sin_holograma')
    expect(findHomologation('vencido').code).toBe('vencida')
    expect([findUnit('Lbs').code, findUnit('l').code, findUnit('GR').code, findUnit('galones').code]).toEqual(['lb', 'L', 'g', 'gal'])
  })
  it('intervalo sugerido por familia; la familia PQS obliga a elegir', () => {
    const by = Object.fromEntries(AGENTS.map(a => [a.code, suggestedHydroYears(a.code)]))
    expect(by).toEqual({ pqs_abc: null, pqs_bc: null, purple_k: null, co2: 5, solkaflam: 12, halotron: 12, afff: 5, agua: 5, agente_humectante: 5, quimico_k: 5, polvo_d: 12, otro: 5 })
    expect(suggestedHydroYears('Halón 1301')).toBe(5)
  })
  it('intervalo: 5, 12, otro de 1 a 30 o no aplica', () => {
    expect([parseHydro('5 años'), parseHydro(12), parseHydro('7'), parseHydro('No aplica'), parseHydro('N/A')]).toEqual([5, 12, 7, 'no_aplica', 'no_aplica'])
    for (const bad of [0, 31, 2.5, '', 'x', undefined]) expect(parseHydro(bad)).toBeNull()
    for (const v of [5, 12, 7, 'no_aplica']) expect(hydroValue(hydroState(v))).toBe(v)
    expect(hydroValue({ choice: '', years: '' })).toBeNull()
    expect(hydroValue({ choice: 'otro', years: '31' })).toBeNull()
  })
  it('"No aplica" no genera vencimientos ni avisos de la prueba hidrostática', () => {
    const ext = { type: 'pqs_abc', lastHydroTest: '1990-01-01', hydroIntervalYears: 'no_aplica' }
    expect(hydroExpiryDate(ext)).toBeNull()
    expect(expiryChecks(ext)).toEqual([])
    expect(alertChecks(ext)).toEqual([])
    expect(hydroExpiryDate({ ...ext, hydroIntervalYears: undefined })).toBe('2002-01-01') // sin dato: como antes
  })
  it('"Otro" guarda el texto libre; lo desconocido se muestra tal cual', () => {
    expect(agentState('Halón 1301')).toEqual({ choice: 'otro', custom: 'Halón 1301' })
    expect(agentValue({ choice: 'otro', custom: ' Halón 1301 ' })).toBe('Halón 1301')
    expect(agentValue({ choice: 'otro', custom: '' })).toBe('otro')
    expect(agentValue(agentState('CO2'))).toBe('co2')
    expect(agentLabel('Halón 1301')).toBe('Halón 1301')
  })
  it('se busca por label, pdf o excel', () => {
    const finds = (code, q) => agentSearchTexts(code).some(t => matchKey(t).includes(matchKey(q)))
    expect(finds('pqs_abc', 'abc')).toBe(true)
    expect(finds('quimico_k', 'clase k')).toBe(true)        // label
    expect(finds('polvo_d', 'polvo clase')).toBe(true)      // excel
    expect(finds('agente_humectante', 'HUMECTANTE')).toBe(true) // pdf
    expect(finds('PQS (Polvo Químico Seco)', 'abc')).toBe(true)
  })
})
