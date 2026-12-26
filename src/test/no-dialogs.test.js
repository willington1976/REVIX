import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

describe('sin diálogos del navegador', () => {
  it('src/ no llama a alert() ni confirm()', () => {
    const found = readdirSync('src', { recursive: true })
      .filter(f => /\.jsx?$/.test(f) && !/\.test\./.test(f))
      .filter(f => /(?<![\w.])(window\.)?(alert|confirm)\s*\(/.test(readFileSync(`src/${f}`, 'utf8')))
    expect(found).toEqual([])
  })
})
