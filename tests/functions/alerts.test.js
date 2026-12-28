import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { syncShared, SHARED_FILES } from '../../scripts/sync-functions-shared.mjs'
import { alertChecks, daysUntil, worstStatus } from '../../src/utils/expiry.js'
import { inTab } from '../../src/utils/inventoryTabs.js'
import { defaultHydroYears } from '../../src/utils/extinguisherTypes.js'

const NOW = new Date('2026-06-01T12:00:00Z') // 1 de junio en Colombia
let fn, shared

beforeAll(async () => {
  syncShared()
  fn = await import('../../functions/alerts.js')
  shared = await import('../../functions/shared/expiry.js')
})

describe('el código compartido es el mismo que usa la aplicación', () => {
  it('functions/shared es copia exacta de src/utils', () => {
    for (const f of SHARED_FILES) {
      expect(readFileSync(`functions/shared/${f}`, 'utf8')).toBe(readFileSync(`src/utils/${f}`, 'utf8'))
    }
  })

  const fixtures = [
    { serial: 'A', type: 'CO2', expiryDate: '2026-05-31' },                      // vencido
    { serial: 'B', type: 'Agua', expiryDate: '2026-07-01' },                      // 30 días: crítico
    { serial: 'C', type: 'Agua', expiryDate: '2026-07-02' },                      // 31 días: advertencia
    { serial: 'D', type: 'Agua', expiryDate: '2026-07-31' },                      // 60 días: advertencia
    { serial: 'E', type: 'Agua', expiryDate: '2026-08-01' },                      // 61 días: sin alerta
    { serial: 'F', type: 'PQS (Polvo Químico Seco)', lastHydroTest: '2014-06-10' }, // 12 años → vence 2026-06-10
    { serial: 'G', type: 'CO2', lastHydroTest: '2021-06-10' },                      // 5 años → vence 2026-06-10
    { serial: 'H', type: 'Halotron', lastHydroTest: '2021-06-10' },                 // 12 años → sin alerta
    { serial: 'I', type: 'Halotron', lastHydroTest: '2021-06-10', hydroIntervalYears: 5 }, // sobrescrito: 5 años
    { serial: 'J', type: 'Halón 1301', lastHydroTest: '2021-06-10' },               // tipo libre → 5 años
    { serial: 'K' },                                                                // sin fechas
  ]

  it('collectAlerts coincide con alertChecks del frontend, extintor por extintor', () => {
    const fromFn = fn.collectAlerts(fixtures, NOW)
    const fromApp = fixtures.flatMap(e => alertChecks(e, NOW).map(c => [e.serial, c.label, c.date, c.days, c.level]))
    expect(fromFn.map(a => [a.serial, a.type, a.date, a.daysLeft, a.level])).toEqual(fromApp)
  })

  it('aplica los umbrales unificados e intervalos por tipo', () => {
    const bySerial = Object.fromEntries(fn.collectAlerts(fixtures, NOW).map(a => [a.serial + ':' + a.type, a.level]))
    expect(bySerial['A:Recarga']).toBe('vencido')
    expect(bySerial['B:Recarga']).toBe('critico')
    expect(bySerial['C:Recarga']).toBe('advertencia')
    expect(bySerial['D:Recarga']).toBe('advertencia')
    expect(bySerial['E:Recarga']).toBeUndefined()
    expect(bySerial['F:Prueba hidrostática']).toBe('critico')
    expect(bySerial['G:Prueba hidrostática']).toBe('critico')
    expect(bySerial['H:Prueba hidrostática']).toBeUndefined()
    expect(bySerial['I:Prueba hidrostática']).toBe('critico')
    expect(bySerial['J:Prueba hidrostática']).toBe('critico')
  })

  it('functions usa las mismas funciones que la app (mismo módulo copiado)', () => {
    expect(shared.hydroIntervalYears({ type: 'Clase D' })).toBe(defaultHydroYears('Clase D'))
    expect(shared.levelFor(30)).toBe('critico')
    expect(shared.levelFor(60)).toBe('advertencia')
    expect(shared.levelFor(-1)).toBe('vencido')
  })
})

describe('notificaciones por organización', () => {
  const users = [
    { id: 'a1', role: 'admin', orgId: 'orgA', fcmToken: 't1' },
    { id: 'i1', role: 'inspector', orgId: 'orgA', fcmToken: 't2' },
    { id: 'i2', role: 'inspector', orgId: 'orgA' },                       // sin token
    { id: 'i3', role: 'inspector', orgId: 'orgA', fcmToken: 't3', active: false },
    { id: 'b1', role: 'admin', orgId: 'orgB', fcmToken: 't4' },
    { id: 'sa', role: 'superadmin', fcmToken: 't5' },
    { id: 'sa2', role: 'superadmin', orgId: 'orgA', fcmToken: 't6' },    // superadmin con orgId: tampoco
    { id: 'old', role: 'inspector', airportCode: 'orgA', fcmToken: 't7' }, // sin migrar: no recibe
  ]
  it('solo admin e inspectores activos con token de ESA organización', () => {
    expect(fn.recipientsFor('orgA', users).map(u => u.id)).toEqual(['a1', 'i1'])
    expect(fn.recipientsFor('orgB', users).map(u => u.id)).toEqual(['b1'])
  })
  it('el superadmin no recibe alertas de ninguna organización', () => {
    for (const org of ['orgA', 'orgB', 'otra']) {
      expect(fn.recipientsFor(org, users).some(u => u.role === 'superadmin')).toBe(false)
    }
  })
  it('ignora organizaciones inactivas', () => {
    expect(fn.isOrgActive({ active: false })).toBe(false)
    expect(fn.isOrgActive({ active: true })).toBe(true)
    expect(fn.isOrgActive({})).toBe(true)
  })
  it('mensaje neutro por gravedad y sin alertas no hay mensaje', () => {
    expect(fn.buildMessage('Colegio X', [])).toBeNull()
    const v = fn.buildMessage('Colegio X', [{ serial: 'A', level: 'vencido' }, { serial: 'B', level: 'critico' }])
    expect(v.title).toContain('1 extintor vencido')
    expect(v.body).toBe('Requiere acción inmediata en Colegio X')
    expect(fn.buildMessage('X', [{ serial: 'A', level: 'critico' }, { serial: 'B', level: 'critico' }]).title).toContain('2 extintores por vencer')
    expect(fn.buildMessage('X', [{ serial: 'A', level: 'advertencia' }]).level).toBe('advertencia')
    const all = JSON.stringify([v, fn.buildMessage('X', [{ serial: 'A', level: 'advertencia' }])])
    expect(all).not.toMatch(/aeropuert|ARFF|UAEAC/i)
  })
  it('un extintor con agente e hidrostática vencidos cuenta una sola vez', () => {
    const m = fn.buildMessage('X', [
      { serial: 'EYP-002', level: 'vencido' }, { serial: 'EYP-002', level: 'vencido' }, { serial: 'EYP-003', level: 'critico' },
    ])
    expect(m.title).toContain('1 extintor vencido')
    expect(fn.worstPerExtinguisher([{ serial: 'A', level: 'advertencia' }, { serial: 'A', level: 'critico' }])).toEqual([{ serial: 'A', level: 'critico' }])
  })
})

describe('un extintor que vence hoy', () => {
  const ext = { serial: 'S-1', type: 'CO2', expiryDate: '2026-12-28' }
  it.each([['00:00'], ['06:00'], ['19:30'], ['23:50']])('a las %s es igual en el cliente y en la function', (hora) => {
    const now = new Date(`2026-12-28T${hora}:00-05:00`)
    expect(daysUntil(ext.expiryDate, now)).toBe(0)
    expect(worstStatus(ext, now).level).toBe('critico')
    expect(inTab(ext, 'warning', now)).toBe(true)
    expect(fn.collectAlerts([ext], now)).toMatchObject([{ daysLeft: 0, level: 'critico' }])
  })
  it('al día siguiente está vencido', () => {
    const now = new Date('2026-12-29T00:10:00-05:00')
    expect(worstStatus(ext, now).level).toBe('vencido')
    expect(fn.collectAlerts([ext], now)[0].level).toBe('vencido')
  })
})
