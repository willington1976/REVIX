import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { plural } from './plural'

describe('plural', () => {
  it('singular solo con 1', () => {
    expect([0, 1, 2].map(n => plural(n, 'extintor', 'extintores'))).toEqual(['extintores', 'extintor', 'extintores'])
  })
  it('src/ no queda con plurales a mano ni "(s)"', () => {
    const found = readdirSync('src', { recursive: true })
      .filter(f => /\.jsx?$/.test(f) && !/\.test\./.test(f) && !f.endsWith('plural.js'))
      .filter(f => /extintor\(es\)|foto\(s\)|[!=]==? ?1 ?\? ?['`]|>1\?'/.test(readFileSync(`src/${f}`, 'utf8')))
    expect(found).toEqual([])
  })
})
