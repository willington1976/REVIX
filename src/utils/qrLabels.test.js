// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildLabelsPDF } from './qrLabels'
import { decodeQRPayload } from './qrHelpers'
import { decodePage, pageText } from '../test/pdfQr'

const list = [
  { id: 'aB3dEfGhIjKlMnOpQrSt', serial: 'S-1', placa: 'Y-1', zone: 'Torre de control', exactLocation: 'Piso 2' },
  { id: 'zY9xWvUtSrQpOnMlKjIh', serial: 'S-2', zone: 'Área pública', exactLocation: 'Junto a la puerta principal del muelle internacional, al lado de la columna amarilla número catorce, detrás del mostrador de información al pasajero, sobre el muro que da hacia la plataforma' },
]

describe('etiquetas QR', () => {
  const pdf = buildLabelsPDF('EYP', list)
  it('una página de 80×80 mm por extintor, y cada QR decodifica al suyo', () => {
    expect(pdf.getNumberOfPages()).toBe(2)
    expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(80, 1)
    expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(80, 1)
    list.forEach((e, i) => expect(decodeQRPayload(decodePage(pdf, i + 1))).toEqual({ orgId: 'EYP', extinguisherId: e.id }))
  })
  it('lleva placa (o serial), zona y ubicación en máximo 2 líneas, sin id de organización', () => {
    expect(pageText(pdf, 1)).toEqual(['Y-1', 'Torre de control', 'Piso 2'])
    const second = pageText(pdf, 2)
    expect(second.slice(0, 2)).toEqual(['S-2', 'Área pública'])
    expect(second).toHaveLength(4)
    expect(second[3]).toMatch(/…$|\x85$/)
    expect([...pageText(pdf, 1), ...second].join(' ')).not.toContain('EYP')
  })
})

describe('etiqueta individual', () => {
  it('registro y ficha usan el mismo diseño', () => {
    for (const page of ['ExtinguisherForm', 'ExtinguisherDetail']) {
      const src = readFileSync(`src/pages/${page}.jsx`, 'utf8')
      expect(src).toContain('buildLabelsPDF(orgId, [')
      expect(src).not.toContain('addImage')
    }
  })
})
