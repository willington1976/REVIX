import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { AIRPORT_SEED, parseArgs, pickOrgName, planUserUpdate } from './migrate-airports-to-orgs.mjs'

describe('migrate-airports-to-orgs', () => {
  it('siembra los valores del código anterior', () => {
    expect(AIRPORT_SEED).toMatchObject({
      sector: 'Aeropuerto', formCode: 'MSER 5.0-12-006', formVersion: '04', formApprovalDate: '29/11/2022',
    })
    expect(AIRPORT_SEED.signatureLabels).toEqual({
      inspector: 'Bombero Inspector', responsable: 'Oficial de Servicio', supervisor: 'Lider de Estacion',
      column: 'FIRMA BOMBERO\nQUE EFECTUO\nLA REVISION',
    })
    expect(AIRPORT_SEED.site.id).toBe('principal')
    expect(AIRPORT_SEED.site.zones).toHaveLength(9)
    expect(AIRPORT_SEED.site.zones).not.toContain('Otro')
  })
  it('dry-run es el modo por defecto; --apply escribe', () => {
    expect(parseArgs([]).apply).toBe(false)
    expect(parseArgs(['--dry-run']).apply).toBe(false)
    expect(parseArgs(['--apply', '--only=EYP,BOG'])).toEqual({ apply: true, only: ['EYP', 'BOG'] })
    expect(() => parseArgs(['--borrar'])).toThrow()
  })
  it('nombre: airportName más frecuente o el código', () => {
    expect(pickOrgName('EYP', [{ airportName: 'El Yopal' }, { airportName: 'El Yopal' }, { airportName: 'X' }]).name).toBe('El Yopal')
    expect(pickOrgName('BOG', [{}]).name).toBe('BOG')
  })
  it('usuarios: solo agrega orgId cuando falta y no toca superadmin', () => {
    expect(planUserUpdate({ role: 'admin', airportCode: 'EYP' }).action).toBe('set')
    expect(planUserUpdate({ role: 'admin', airportCode: 'EYP', orgId: 'EYP' }).action).toBe('skip')
    expect(planUserUpdate({ role: 'admin', airportCode: 'EYP', orgId: 'OTRA' }).action).toBe('skip')
    expect(planUserUpdate({ role: 'superadmin', airportCode: 'EYP' }).action).toBe('skip')
  })
  it('sin credenciales falla con mensaje claro y sin escribir', () => {
    let err
    try {
      execFileSync(process.execPath, ['scripts/migrate-airports-to-orgs.mjs'], {
        env: { PATH: process.env.PATH }, stdio: 'pipe',
      })
    } catch (e) { err = e }
    expect(err).toBeTruthy()
    expect(String(err.stderr)).toContain('FIREBASE_SERVICE_ACCOUNT')
  }, 15000) // arranca un proceso de node: con el equipo cargado pasa de 5 s
})
