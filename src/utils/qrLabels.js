// Etiquetas QR de 80×80 mm, una por página (descarga individual y por lote).
// No llevan el id de la organización ni el nombre de la empresa (el id solo va dentro del QR).
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import { jsPDF } from 'jspdf'
import { encodeQRPayload } from './qrHelpers'

const QR = { x: 13, y: 4, side: 54 }
const WIDTH = 74

// Primeras `max` líneas de un texto; si sobra, la última termina en "…".
function clamp(pdf, text, max) {
  const lines = pdf.splitTextToSize(String(text || ''), WIDTH)
  if (lines.length <= max) return lines
  let last = lines[max - 1]
  while (last && pdf.getTextWidth(last + '…') > WIDTH) last = last.slice(0, -1)
  return [...lines.slice(0, max - 1), last + '…']
}

// El QR se dibuja en vectores a partir del SVG de qrcode.react (nítido a cualquier tamaño).
function drawQR(pdf, root, host, value) {
  flushSync(() => root.render(createElement(QRCodeSVG, { value, level: 'H' })))
  const cells = Number(host.querySelector('svg').getAttribute('viewBox').split(' ')[2])
  const m = QR.side / cells
  pdf.setFillColor(0, 0, 0)
  for (const [, x, y, w] of host.innerHTML.matchAll(/M(\d+)[ ,](\d+) ?h(\d+)v1H\d+z/g)) {
    pdf.rect(QR.x + x * m, QR.y + y * m, w * m, m, 'F')
  }
}

export function buildLabelsPDF(orgId, extinguishers) {
  const pdf = new jsPDF({ format: [80, 80], unit: 'mm' })
  const host = document.createElement('div')
  const root = createRoot(host)
  extinguishers.forEach((e, i) => {
    if (i) pdf.addPage([80, 80])
    drawQR(pdf, root, host, encodeQRPayload(orgId, e.id))
    const plate = String(e.placa || e.serial)
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18)
    const fit = WIDTH / pdf.getTextWidth(plate)
    if (fit < 1) pdf.setFontSize(18 * fit)
    pdf.text(plate, 40, 65, { align: 'center' })
    pdf.setFontSize(8)
    pdf.text(clamp(pdf, e.zone, 1), 40, 70, { align: 'center' })
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(6)
    pdf.text(clamp(pdf, e.exactLocation, 2), 40, 74, { align: 'center' })
  })
  root.unmount()
  return pdf
}
