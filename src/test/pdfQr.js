// Lee una página de un jsPDF: rasteriza sus rectángulos y decodifica el QR (ZXing de html5-qrcode).
import { createRequire } from 'node:module'
const ZXing = createRequire(import.meta.url)('../../node_modules/html5-qrcode/third_party/zxing-js.umd.js')

const PX = 4 // píxeles por punto PDF
const ops = (pdf, page) => pdf.internal.pages[page].join('\n')

export function decodePage(pdf, page) {
  const size = Math.round(pdf.internal.pageSize.getWidth() * pdf.internal.scaleFactor * PX)
  const lum = new Uint8ClampedArray(size * size).fill(255)
  for (const m of ops(pdf, page).matchAll(/^([\d.]+) ([\d.]+) ([\d.]+) (-[\d.]+) re$/gm)) {
    const [x, y, w, h] = m.slice(1).map(Number)
    const x0 = Math.round(x * PX), x1 = Math.round((x + w) * PX)
    const y0 = Math.round(size - y * PX), y1 = Math.round(size - (y + h) * PX)
    for (let row = y0; row < y1; row++) lum.fill(0, row * size + x0, row * size + x1)
  }
  const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.RGBLuminanceSource(lum, size, size)))
  return new ZXing.QRCodeReader().decode(bitmap).getText()
}

export const pageText = (pdf, page) => [...ops(pdf, page).matchAll(/\((.*)\) Tj/g)].map(m => m[1])
