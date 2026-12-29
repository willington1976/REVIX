import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { REVIX_LOGO } from './revixLogo'
import { resolveSignatureLabels } from './signatureLabels'
import { formatDate } from './dates'
import { titleName } from './signers'
import { findAgent, findHomologation } from './catalog'

// Réplica del formato oficial MSER 5.0-12-006 v04 (docs/formatos/MSER-5.0-12-006-v04.docx).
// La estructura no se modifica: por organización solo cambian el logo, los tres valores de
// control documental (clave, versión, fecha de aprobación) y los cargos que firman.
// Medidas en mm tomadas del .docx; fuente Helvetica (equivalente métrico de Arial).

const PAGE_W = 279.4, PAGE_H = 215.9          // carta horizontal
const MARGIN = 20                              // márgenes de 20 mm
const FOOTER_BASELINE = PAGE_H - 10 - 0.6      // pie a 10 mm del borde inferior
const LW = 0.18                                // borde sencillo de 0,5 pt
const BLACK = [0, 0, 0], GRAY = [191, 191, 191]

// Encabezado (tabla de 3 filas con el logo combinado a la izquierda).
const HDR_X = 17.4, HDR_Y = 15
const HDR_COLS = [42.5, 50, 45, 102.5]
const HDR_ROWS = [7.04, 20.76, 8.08]
const HDR_H = HDR_ROWS[0] + HDR_ROWS[1] + HDR_ROWS[2]

// Tabla principal: ancho de cada una de las 22 columnas y alturas del encabezado.
const TBL_X = 21
const W = [10.3, 19.5, 5.9, 5.5, 5.9, 5.9, 5.9, 8.9, 6.2, 7.5, 5, 5, 5, 5, 5, 5, 7.5, 20, 17.5, 25, 25, 30]
const X = W.reduce((acc, w, i) => (acc.push(i ? acc[i - 1] + W[i - 1] : TBL_X), acc), [])
const TBL_W = W.reduce((a, b) => a + b, 0)
const TH = [9.54, 3.25, 20.09]                 // filas del encabezado de la tabla
const TH_TOTAL = TH[0] + TH[1] + TH[2]
const ROW_H = 6.07, MIN_ROWS = 7
const LINE = 4.9, SIG_BLOCK = LINE * 9          // bloque de firmas: 2 renglones en blanco + 7
const BODY_TOP = 59.6                          // la tabla arranca a 59,6 mm, como en el original
const BODY_BOTTOM = PAGE_H - MARGIN

const span = (a, b) => W.slice(a, b + 1).reduce((s, w) => s + w, 0)
const mm = (pt) => pt * 0.3528

function chk(val) {
  if (val===true  || val===1 || val==='true')  return 'OK'
  if (val===false || val===0 || val==='false') return 'F'
  return '--'
}

// El formato marca el agente con "X" en una casilla; no imprime su nombre.
// `legacy`: informe sin `printed.rev`. Se imprime como salió al emitirlo (solo por texto; AFFF en SOLKAFLAM).
function tipoBucket(type, legacy) {
  if (!type) return {pos:'',sol:'',co2:'',agua:'',otro:''}
  const column = !legacy && findAgent(type)?.column
  if (column) return {pos:'',sol:'',co2:'',agua:'',otro:'', [column === 'pqs' ? 'pos' : column]:'X'}
  // Texto libre que no está en el catálogo, o informe anterior.
  const t = type.toUpperCase()
  if (t.includes('CO2'))                                         return {pos:'',sol:'',co2:'X',agua:'',otro:''}
  if (t.includes('AGUA'))                                        return {pos:'',sol:'',co2:'',agua:'X',otro:''}
  if (t.includes('PQS')||t.includes('POLVO'))                   return {pos:'X',sol:'',co2:'',agua:'',otro:''}
  if (t.includes('HALOTRON')||t.includes('SOLKAFLAM')||
      (legacy && (t.includes('ESPUMA')||t.includes('AFFF'))))     return {pos:'',sol:'X',co2:'',agua:'',otro:''}
  return                                                                {pos:'',sol:'',co2:'',agua:'',otro:'X'}
}

// jsPDF solo admite PNG y JPEG.
function imageFormat(dataUrl) {
  const m = /^data:image\/(\w+)/.exec(dataUrl || '')
  const t = m ? m[1].toLowerCase() : ''
  return t === 'jpeg' || t === 'jpg' ? 'JPEG' : t === 'png' ? 'PNG' : null
}

// Logo de la organización (proporcional dentro de la celda) o, si no hay o falla, el de REVIX.
function drawLogo(doc, logo) {
  const pad = 2, boxW = HDR_COLS[0] - 2 * pad, boxH = HDR_H - 2 * pad
  const x0 = HDR_X + pad, y0 = HDR_Y + pad
  if (logo?.dataUrl && imageFormat(logo.dataUrl)) {
    try {
      const k = Math.min(boxW / logo.width, boxH / logo.height)
      const w = logo.width * k, h = logo.height * k
      doc.addImage(logo.dataUrl, imageFormat(logo.dataUrl), x0 + (boxW - w) / 2, y0 + (boxH - h) / 2, w, h)
      return
    } catch { /* cae al logo REVIX */ }
  }
  const s = Math.min(boxW, boxH)
  try { doc.addImage(REVIX_LOGO, 'PNG', x0 + (boxW - s) / 2, y0 + (boxH - s) / 2, s, s) } catch { /* sin logo */ }
}

function box(doc, x, y, w, h, fill) {
  if (fill) { doc.setFillColor(...fill); doc.rect(x, y, w, h, 'FD') } else doc.rect(x, y, w, h)
}

// Texto horizontal centrado en una celda (admite saltos de línea y ajuste al ancho).
function cellText(doc, text, x, y, w, h, size, bold = false, bottom = false) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size)
  const lines = doc.splitTextToSize(String(text), w - 1.2)
  const lh = mm(size) * 1.15
  const top = (bottom ? y + h - lines.length * lh - 1 : y + (h - lines.length * lh) / 2) + mm(size) * 0.82
  lines.forEach((l, i) => doc.text(l, x + w / 2, top + i * lh, { align: 'center' }))
}

// Texto vertical (de abajo hacia arriba, como "btLr" de Word). `center` lo centra a lo largo
// de la celda; si no, arranca desde el borde inferior.
function verticalText(doc, text, x, y, w, h, size, center) {
  doc.setFont('helvetica', 'normal'); doc.setFontSize(size)
  const lines = doc.splitTextToSize(String(text), h - 1.5)
  const lh = mm(size) * 1.15
  const left = x + (w - lines.length * lh) / 2 + mm(size) * 0.82
  lines.forEach((l, i) => {
    const len = doc.getTextWidth(l)
    const ty = center ? y + (h + len) / 2 : y + h - 0.8
    doc.text(l, left + i * lh, ty, { angle: 90 })
  })
}

// Encabezado de cada página: logo + FORMATO / título / clave-versión-fecha de aprobación.
function drawPageHeader(doc, branding) {
  doc.setDrawColor(...BLACK); doc.setLineWidth(LW); doc.setTextColor(...BLACK)
  const [wl, w1, w2, w3] = HDR_COLS
  const xr = HDR_X + wl, wr = w1 + w2 + w3
  box(doc, HDR_X, HDR_Y, wl, HDR_H)
  drawLogo(doc, branding?.logo)
  let y = HDR_Y
  box(doc, xr, y, wr, HDR_ROWS[0], GRAY)
  cellText(doc, 'FORMATO', xr, y, wr, HDR_ROWS[0], 12, true)
  y += HDR_ROWS[0]
  box(doc, xr, y, wr, HDR_ROWS[1])
  cellText(doc, 'REVISIÓN TÉCNICA DE EXTINTORES', xr, y, wr, HDR_ROWS[1], 12)
  y += HDR_ROWS[1]
  // La fila de control documental aparece siempre; sin valor queda la línea en blanco.
  const blank = '________'
  const cells = [
    [`Clave: ${branding?.formCode || blank}`, w1],
    [`Versión: ${branding?.formVersion || blank}`, w2],
    [`Fecha de aprobación: ${branding?.formApprovalDate || blank}`, w3],
  ]
  let x = xr
  cells.forEach(([t, w]) => { box(doc, x, y, w, HDR_ROWS[2]); cellText(doc, t, x, y, w, HDR_ROWS[2], 8, true); x += w })
}

// Encabezado de la tabla (estructura exacta del formato, con celdas combinadas).
function drawTableHeader(doc, signatureColumn) {
  doc.setDrawColor(...BLACK); doc.setLineWidth(LW); doc.setTextColor(...BLACK)
  const y0 = BODY_TOP, y1 = y0 + TH[0], y2 = y1 + TH[1], yEnd = y2 + TH[2]
  const full = TH_TOTAL

  // Nº y UBICACIÓN
  ;[[0, 'Nº'], [1, 'UBICACIÓN']].forEach(([i, t]) => { box(doc, X[i], y0, W[i], full); cellText(doc, t, X[i], y0, W[i], full, 8, false, true) })

  // TIPO: rótulo arriba, nombres verticales debajo
  box(doc, X[2], y0, span(2, 6), TH[0]); cellText(doc, 'TIPO', X[2], y0, span(2, 6), TH[0], 8)
  ;[[2, 'PQS', 8], [3, 'SOLKAFLAM', 7], [4, 'CO2', 8], [5, 'AGUA', 8], [6, 'OTRO', 8]].forEach(([i, t, s]) => {
    box(doc, X[i], y1, W[i], TH[1] + TH[2]); verticalText(doc, t, X[i], y1, W[i], TH[1] + TH[2], s, false)
  })

  // CAPACIDAD (vertical, combinada en las 3 filas)
  box(doc, X[7], y0, W[7], full); verticalText(doc, 'CAPACIDAD', X[7], y0, W[7], full, 8, false)

  // REVISIÓN ESTADO GENERAL: rótulo arriba, ocho ítems verticales debajo
  box(doc, X[8], y0, span(8, 15), TH[0] + TH[1])
  cellText(doc, 'REVISIÓN ESTADO GENERAL', X[8], y0, span(8, 15), TH[0] + TH[1], 8)
  ;[[8, 'PINTURA', 8], [9, 'MANIJA DE TRANSPORTE', 7], [10, 'MANGUERA', 7], [11, 'PRESIÓN', 8],
    [12, 'MANOMETRO', 6], [13, 'BOQUILLA', 8], [14, 'CORNETA', 8], [15, 'PASADOR', 8]].forEach(([i, t, s]) => {
    box(doc, X[i], y2, W[i], TH[2])
    verticalText(doc, t, X[i], y2, W[i], TH[2], s, i !== 10)
  })

  // SEÑALIZACIÓN: columna independiente, fuera del grupo
  box(doc, X[16], y0, W[16], full); verticalText(doc, 'SEÑALIZACIÓN', X[16], y0, W[16], full, 8, false)

  // Columnas horizontales
  ;[[17, '# PLACA INVENTARIO'], [18, 'FECHA ÚLT TEST'], [19, 'HOMOLOGRAMA'], [20, 'OBSERVACIONES'], [21, signatureColumn]]
    .forEach(([i, t]) => { box(doc, X[i], y0, W[i], full); cellText(doc, t, X[i], y0, W[i], full, 7, false, true) })
  return yEnd
}

// Línea de firma como en el original: etiqueta de 12 pt y guiones bajos.
function signatureLine(doc, label, y, { tab, count }, value) {
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12)
  doc.text(label, MARGIN, y)
  let x = MARGIN + doc.getTextWidth(label)
  if (tab) x = MARGIN + Math.ceil((x - MARGIN + 0.01) / 12.5) * 12.5   // tabulación de 12,5 mm
  doc.text('_'.repeat(count), x, y)
  if (value) { doc.setFontSize(10); doc.text(String(value), x + 2, y - 0.9) }
}

// branding: resultado de loadOrgBranding(org) (opcional).
export function generateInspectionPDF(inspection, extinguishers, omitidos=[], branding={}) {
  void omitidos
  const doc = new jsPDF({ orientation:'landscape', unit:'mm', format:'letter' })
  const sig = resolveSignatureLabels(branding?.signatureLabels)
  // Firmantes: los de la copia guardada en el informe; los informes anteriores solo tienen inspector.
  const signers = inspection.printed?.signers || {}
  const inspectors = [signers.inspector || inspection.inspectorName, signers.second].map(titleName).filter(Boolean).join(' – ')

  const rows = extinguishers.map((e,i) => {
    const tb  = tipoBucket(e.type, !inspection.printed?.rev)
    return [
      i+1,
      `${e.zone||''}\n${e.exactLocation||''}`,
      tb.pos, tb.sol, tb.co2, tb.agua, tb.otro,
      e.capacity||'',
      chk(e.checks?.paint),
      chk(e.checks?.handle),
      chk(e.checks?.hose),
      chk(e.checks?.pressure),
      chk(e.checks?.pressure),   // manometro
      chk(e.checks?.nozzle),     // boquilla
      chk(e.checks?.nozzle),     // corneta
      chk(e.checks?.pasador),
      chk(e.checks?.signage),
      e.placa||'',
      formatDate(e.lastHydroTest),
      findHomologation(e.homolograma)?.pdf ?? String(e.homolograma||'').replace(/_/g,' ').toUpperCase(),
      e.novedad||'',
      inspectors,
    ]
  })
  // La plantilla tiene 7 filas como mínimo: se completan con filas en blanco.
  while (rows.length < MIN_ROWS) rows.push(Array(W.length).fill(''))

  const headerEnd = BODY_TOP + TH_TOTAL
  const columnStyles = Object.fromEntries(W.map((w, i) => [i, { cellWidth: w }]))
  columnStyles[1].halign = 'left'
  columnStyles[20].halign = 'left'

  autoTable(doc, {
    startY: headerEnd,
    showHead: 'never',
    margin: { left: TBL_X, right: PAGE_W - TBL_X - TBL_W, top: headerEnd, bottom: MARGIN + SIG_BLOCK },   // deja sitio al bloque de firmas en cada página
    tableWidth: TBL_W,
    theme: 'plain',
    body: rows,
    styles: {
      font: 'helvetica', fontSize: 7, cellPadding: 0.5, minCellHeight: ROW_H,
      lineColor: BLACK, lineWidth: LW, textColor: BLACK, fillColor: false,
      halign: 'center', valign: 'middle', overflow: 'linebreak',
    },
    columnStyles,
    didParseCell(data) {
      if (data.column.index >= 8 && data.column.index <= 16) data.cell.styles.fontSize = 6
      if (data.column.index >= 2 && data.column.index <= 6 && data.cell.raw === 'X') data.cell.styles.fontStyle = 'bold'
    },
    didDrawPage() {
      drawPageHeader(doc, branding)
      drawTableHeader(doc, sig.column)
    },
    rowPageBreak: 'avoid',
  })

  // ── Bloque de firmas: "Fecha" + tres líneas, tras dos renglones en blanco ──
  let y = doc.lastAutoTable.finalY + 2 * LINE + 3.5
  if (y - 3.5 + LINE * 7 > BODY_BOTTOM) {            // no cabe: va en una página nueva
    doc.addPage()
    drawPageHeader(doc, branding)
    y = BODY_TOP + 2 * LINE + 3.5
  }
  doc.setTextColor(...BLACK)
  signatureLine(doc, 'Fecha', y, { tab: true, count: 29 }, formatDate(inspection.date))
  signatureLine(doc, sig.inspector, y + 2 * LINE, { tab: false, count: 61 }, inspectors)
  signatureLine(doc, sig.responsable, y + 4 * LINE, { tab: true, count: 61 }, titleName(signers.officer))
  signatureLine(doc, sig.supervisor, y + 6 * LINE, { tab: true, count: 61 }, titleName(signers.leader))

  // ── Pie: "Página: X de Y" abajo a la derecha, en todas las páginas ──
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    doc.setFontSize(8); doc.setTextColor(...BLACK)
    const right = PAGE_W - MARGIN
    const parts = [['Página:', true], [' ', false], [String(p), true], [' de ', false], [String(total), true]]
    let x = right
    for (const [t, b] of [...parts].reverse()) {
      doc.setFont('helvetica', b ? 'bold' : 'normal')
      x -= doc.getTextWidth(t)
      doc.text(t, x, FOOTER_BASELINE)
    }
  }

  return doc
}
