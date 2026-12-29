import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// exceljs (~900 kB) y la pantalla de importar no se guardan en los celulares: se piden con conexión.
describe('precache (vite.config.js)', () => {
  const config = readFileSync('vite.config.js', 'utf8')
  it('excluye exceljs y la pantalla de importar', () => {
    const ignored = /globIgnores: \[(.*)\]/.exec(config)?.[1]
    expect(ignored).toContain("'**/exceljs*.js'")
    expect(ignored).toContain("'**/ImportInventory*.js'")
  })
})
