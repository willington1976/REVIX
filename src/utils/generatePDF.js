import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { REVIX_LOGO } from './revixLogo'
import { reportOrgName } from './reportMeta'
import { resolveSignatureLabels } from './signatureLabels'
import { ARCHIVO_COND_BOLD, ATKINSON_REGULAR, ATKINSON_BOLD } from './pdfFonts'

// Tipografía del sistema "Tarjeta de inspección": Archivo condensada para títulos y rótulos,
// Atkinson Hyperlegible Next para el cuerpo. Solo cambian fuentes y colores, no la estructura.
const F_HEAD = 'ArchivoCond'
const F_BODY = 'AtkinsonNext'
function registerFonts(doc) {
  doc.addFileToVFS('ArchivoCond-Bold.ttf', ARCHIVO_COND_BOLD)
  doc.addFileToVFS('AtkinsonNext-Regular.ttf', ATKINSON_REGULAR)
  doc.addFileToVFS('AtkinsonNext-Bold.ttf', ATKINSON_BOLD)
  doc.addFont('ArchivoCond-Bold.ttf', F_HEAD, 'normal')
  doc.addFont('ArchivoCond-Bold.ttf', F_HEAD, 'bold')
  doc.addFont('AtkinsonNext-Regular.ttf', F_BODY, 'normal')
  doc.addFont('AtkinsonNext-Bold.ttf', F_BODY, 'bold')
}

// Paleta del sistema (RGB): tinta, tinta secundaria, regla, retícula y superficie.
const INK = [29,27,23], INK2 = [87,81,74], RULE = [140,130,115], GRID = [221,213,195], CARD = [248,244,234]

function chk(val) {
  if (val===true  || val===1 || val==='true')  return 'OK'
  if (val===false || val===0 || val==='false') return 'F'
  return '--'
}

function tipoBucket(type) {
  if (!type) return {pos:'',sol:'',co2:'',agua:'',otro:''}
  const t = type.toUpperCase()
  if (t.includes('CO2'))                                         return {pos:'',sol:'',co2:'X',agua:'',otro:''}
  if (t.includes('AGUA'))                                        return {pos:'',sol:'',co2:'',agua:'X',otro:''}
  if (t.includes('PQS')||t.includes('POLVO'))                   return {pos:'X',sol:'',co2:'',agua:'',otro:''}
  if (t.includes('HALOTRON')||t.includes('SOLKAFLAM')||
      t.includes('ESPUMA')||t.includes('AFFF'))                 return {pos:'',sol:'X',co2:'',agua:'',otro:''}
  return                                                                {pos:'',sol:'',co2:'',agua:'',otro:'X'}
}

// Columns that need vertical text in header row 2
// index = column index in the table (0-based)
const VERTICAL_COLS = {
  2:  'POS',
  3:  'SOLKAFLAM',
  4:  'CO2',
  5:  'AGUA',
  6:  'OTRO',
  7:  'CAPACIDAD',
  8:  'PINTURA',
  9:  ['MANIJA DE','TRANSPORTE'],
  10: 'MANGUERA',
  11: 'PRESION',
  12: 'MANOMETRO',
  13: 'BOQUILLA',
  14: 'CORNETA',
  15: 'PASADOR',
  16: 'SEÑALIZACION',
}

// Recorta el texto para que quepa en `maxW` mm con la fuente actual.
function fit(doc, text, maxW) {
  let t = String(text ?? '')
  while (t.length > 1 && doc.getTextWidth(t) > maxW) t = t.slice(0, -2) + '…'
  return t
}

const LOGO_BOX = 26 // mm

// jsPDF solo admite PNG y JPEG.
function imageFormat(dataUrl) {
  const m = /^data:image\/(\w+)/.exec(dataUrl || '')
  const t = m ? m[1].toLowerCase() : ''
  return t === 'jpeg' || t === 'jpg' ? 'JPEG' : t === 'png' ? 'PNG' : null
}

// Dibuja el logo de la organización (proporcional dentro de LOGO_BOX) o, si falla, el de REVIX.
function drawLogo(doc, logo) {
  const x0 = 5 + (35 - LOGO_BOX) / 2, y0 = 6
  if (logo?.dataUrl && imageFormat(logo.dataUrl)) {
    try {
      const k = Math.min(LOGO_BOX / logo.width, LOGO_BOX / logo.height)
      const w = logo.width * k, h = logo.height * k
      doc.addImage(logo.dataUrl, imageFormat(logo.dataUrl), x0 + (LOGO_BOX - w) / 2, y0 + (LOGO_BOX - h) / 2, w, h)
      return
    } catch { /* cae al logo REVIX */ }
  }
  try { doc.addImage(REVIX_LOGO, 'PNG', x0, y0, LOGO_BOX, LOGO_BOX) } catch { /* sin logo */ }
}

// Franja institucional (código, versión, fecha de aprobación): solo si la organización la configuró.
const hasFormStrip = (b) => !!(b?.formCode || b?.formVersion || b?.formApprovalDate)
const stripHeight = (b) => (hasFormStrip(b) ? 8 : 0)

function drawPageHeader(doc, inspection, branding, W, LG, MG, BK, DG) {
  const orgName = reportOrgName(inspection)
  // Outer border
  doc.setDrawColor(...MG); doc.setLineWidth(0.4)
  doc.rect(5, 5, W-10, H_HEADER)

  // Vertical divider after logo
  doc.setLineWidth(0.3)
  doc.line(40, 5, 40, 5+H_HEADER)
  doc.line(W-45, 5, W-45, 15)

  // FORMATO — full width gray band
  doc.setFillColor(...LG)
  doc.rect(40, 5, W-10-35, 10, 'F')
  doc.rect(40, 5, W-10-35, 10)
  doc.setFont(F_HEAD,'bold'); doc.setFontSize(10); doc.setTextColor(...BK)
  doc.text('FORMATO', 40+(W-10-35)/2, 11.5, {align:'center'})

  // Logo cell white background
  doc.setFillColor(255,255,255)
  doc.rect(5.5, 5.5, 34, H_HEADER-0.5, 'F')
  drawLogo(doc, branding?.logo)

  // Title
  const cx = 40+(W-10-40)/2
  doc.setFont(F_HEAD,'bold'); doc.setFontSize(13); doc.setTextColor(...BK)
  doc.text('REVISION TECNICA DE EXTINTORES', cx, 5+14, {align:'center'})
  doc.setFont(F_BODY,'normal'); doc.setFontSize(7); doc.setTextColor(...DG)
  doc.text(fit(doc, `Organizacion: ${orgName}   |   NIT: ${inspection.orgNit || '--'}   |   Sede: ${inspection.siteName || '--'}`, W-10-45), cx, 5+21, {align:'center'})
  doc.text(`Inspector: ${inspection.inspectorName}   |   Fecha: ${inspection.date}   |   Hora inicio: ${inspection.startTime||'--'}   Hora fin: ${inspection.endTime||'--'}`, cx, 5+26, {align:'center'})

  // Franja institucional (opcional)
  if (!hasFormStrip(branding)) return
  const mY = 5+H_HEADER
  doc.setDrawColor(...MG); doc.rect(5, mY, W-10, 8)
  const mw=(W-10)/3
  doc.line(5+mw,mY,5+mw,mY+8); doc.line(5+mw*2,mY,5+mw*2,mY+8)
  doc.setFont(F_BODY,'bold'); doc.setFontSize(6.5); doc.setTextColor(...BK)
  const cells = [
    `Clave: ${branding.formCode || '--'}`,
    `Version: ${branding.formVersion || '--'}`,
    `Fecha de aprobacion: ${branding.formApprovalDate || '--'}`,
  ]
  cells.forEach((t, i) => doc.text(fit(doc, t, mw-4), 5+mw*i+mw/2, mY+5, {align:'center'}))
}

const H_HEADER = 32 // header block height in mm

// branding: resultado de loadOrgBranding(org) (opcional).
export function generateInspectionPDF(inspection, extinguishers, omitidos=[], branding={}) {
  const doc = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' })
  registerFonts(doc)
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()

  const sig = resolveSignatureLabels(branding?.signatureLabels)
  const BK=INK, WH=CARD, LG=GRID, MG=RULE, DG=INK2

  // Draw header on page 1
  drawPageHeader(doc, inspection, branding, W, LG, MG, BK, DG)

  // ── TABLE ────────────────────────────────────────────
  const tY = 5 + H_HEADER + stripHeight(branding) + 1  // header + franja opcional + gap

  const rows = extinguishers.map((e,i) => {
    const tb  = tipoBucket(e.type)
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
      e.lastHydroTest||'',
      e.homolograma&&e.homolograma!=='sin_homolograma'?e.homolograma.replace(/_/g,' ').toUpperCase():'',
      e.novedad||'',
      inspection.inspectorName,
    ]
  })

  const HEAD_H = 28 // height reserved for vertical text headers

  autoTable(doc, {
    startY: tY,
    margin: {left:5, right:5, top: 5+H_HEADER+stripHeight(branding)+1},
    head: [
      // ROW 1 — group labels (horizontal)
      [
        {content:'N°',       rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold'}},
        {content:'UBICACION',rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold'}},
        {content:'TIPO',     colSpan:5, styles:{halign:'center',fontStyle:'bold'}},
        // col 7 = CAPACIDAD — rowSpan:2, text drawn vertically in didDrawCell
        {content:'',         rowSpan:2, styles:{valign:'middle',halign:'center'}},
        {content:'REVISION ESTADO GENERAL', colSpan:9, styles:{halign:'center',fontStyle:'bold'}},
        {content:'# PLACA\nINVENT.',  rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold',fontSize:5.5}},
        {content:'FECHA\nULT TEST',   rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold',fontSize:5.5}},
        {content:'HOMOLOG.',           rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold',fontSize:5.5}},
        {content:'OBSERVACIONES',      rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold',fontSize:5.5}},
        {content:sig.column, rowSpan:2, styles:{valign:'middle',halign:'center',fontStyle:'bold',fontSize:5}},
      ],
      // ROW 2 — vertical column names (content empty — drawn in didDrawCell)
      [
        {content:'', styles:{minCellHeight:HEAD_H}}, // POS
        {content:'', styles:{minCellHeight:HEAD_H}}, // SOLKAFLAM
        {content:'', styles:{minCellHeight:HEAD_H}}, // CO2
        {content:'', styles:{minCellHeight:HEAD_H}}, // AGUA
        {content:'', styles:{minCellHeight:HEAD_H}}, // OTRO
        // col 7 CAPACIDAD handled by rowSpan above
        {content:'', styles:{minCellHeight:HEAD_H}}, // PINTURA
        {content:'', styles:{minCellHeight:HEAD_H}}, // MANIJA DE TRANSPORTE
        {content:'', styles:{minCellHeight:HEAD_H}}, // MANGUERA
        {content:'', styles:{minCellHeight:HEAD_H}}, // PRESION
        {content:'', styles:{minCellHeight:HEAD_H}}, // MANOMETRO
        {content:'', styles:{minCellHeight:HEAD_H}}, // BOQUILLA
        {content:'', styles:{minCellHeight:HEAD_H}}, // CORNETA
        {content:'', styles:{minCellHeight:HEAD_H}}, // PASADOR
        {content:'', styles:{minCellHeight:HEAD_H}}, // SEÑALIZACION
      ],
    ],
    body: rows,
    styles: {
      fontSize:6, cellPadding:{top:1.2,bottom:1.2,left:0.8,right:0.8},
      lineColor:MG, lineWidth:0.2, textColor:BK, font:F_BODY,
      halign:'center', valign:'middle',
    },
    headStyles: {
      fillColor:WH, textColor:BK, fontStyle:'bold', fontSize:6,
      lineColor:MG, lineWidth:0.2, halign:'center', valign:'middle',
    },
    columnStyles: {
      0:  {cellWidth:6},
      1:  {cellWidth:34, halign:'left'},
      2:  {cellWidth:7},   // POS
      3:  {cellWidth:7},   // SOLKAFLAM
      4:  {cellWidth:7},   // CO2
      5:  {cellWidth:7},   // AGUA
      6:  {cellWidth:7},   // OTRO
      7:  {cellWidth:8},   // CAPACIDAD
      8:  {cellWidth:7},   // PINTURA
      9:  {cellWidth:8},   // MANIJA DE TRANSPORTE
      10: {cellWidth:8},   // MANGUERA
      11: {cellWidth:7},   // PRESION
      12: {cellWidth:9},   // MANOMETRO
      13: {cellWidth:8},   // BOQUILLA
      14: {cellWidth:8},   // CORNETA
      15: {cellWidth:8},   // PASADOR
      16: {cellWidth:10},  // SEÑALIZACION
      17: {cellWidth:11, fontSize:5.2},  // # PLACA
      18: {cellWidth:11, fontSize:5.2},  // FECHA ULT TEST
      19: {cellWidth:10, fontSize:5.2},  // HOMOLOG
      20: {cellWidth:'auto'}, // OBSERV
      21: {cellWidth:16},  // FIRMA
    },

    didDrawCell(data) {
      // Only act on header row 2 (rowIndex 1) for vertical columns
      if (data.section !== 'head') return

      const ci = data.column.index

      // CAPACIDAD is rowSpan:2 starting at row 0 — handle separately
      if (data.row.index === 0 && ci === 7) {
        const { x, y, width, height } = data.cell
        doc.setFillColor(...WH)
        doc.rect(x+0.1, y+0.1, width-0.2, height-0.2, 'F')
        doc.setFont(F_HEAD,'bold')
        doc.setFontSize(6)
        doc.setTextColor(...BK)
        doc.text('CAPACIDAD', x+width/2, y+height-2, {angle:90, align:'left'})
        return
      }

      if (data.row.index !== 1) return

      const label = VERTICAL_COLS[ci]
      if (!label) return

      const { x, y, width, height } = data.cell

      // Paint white to erase any autotable text
      doc.setFillColor(...WH)
      doc.rect(x+0.1, y+0.1, width-0.2, height-0.2, 'F')

      // Draw vertical text — rotated 90° (bottom to top, reading upward)
      doc.setFont(F_HEAD,'bold')
      doc.setFontSize(6)
      doc.setTextColor(...BK)

      const textX = x + width/2     // center horizontally
      const textY = y + height - 2  // start near bottom

      if (Array.isArray(label)) {
        // Multi-line vertical text reading bottom to top
        // angle:90 draws text going upward from textY
        // Line 0 = first word (bottom), Line 1 = second word (above it)
        const lineGap = 11.5
        doc.text(label[0], textX, textY,           {angle:90, align:'left'})
        doc.text(label[1], textX, textY - lineGap, {angle:90, align:'left'})
      } else {
        doc.text(label, textX, textY, {angle:90, align:'left'})
      }
    },

    didDrawPage() {
      // Repeat institutional header on every page
      drawPageHeader(doc, inspection, branding, W, LG, MG, BK, DG)
    },

    didParseCell(data) {
      if (data.section!=='body') return
      if (data.column.index>=2&&data.column.index<=6&&data.cell.raw==='X') {
        data.cell.styles.fontStyle='bold'
      }
    },

    alternateRowStyles: {fillColor:CARD},
    rowPageBreak:'avoid',
  })

  const finalY = doc.lastAutoTable.finalY

  // ── SIGNATURES — last page only, compact, same font as table body ──
  const sigY = Math.min(finalY+6, H-30)
  doc.setFont(F_BODY,'normal'); doc.setFontSize(6)
  doc.setTextColor(...BK); doc.setDrawColor(...BK); doc.setLineWidth(0.25)

  ;[
    {label:'Fecha',              value: inspection.date},
    {label:sig.inspector, value: inspection.inspectorName},
    {label:sig.responsable, value: ''},
    {label:sig.supervisor, value: ''},
  ].forEach((s,i) => {
    const y = sigY + i*7
    doc.setFont(F_BODY,'bold'); doc.setFontSize(6)
    doc.text(s.label, 8, y)
    const lw = doc.getStringUnitWidth(s.label)*6*0.352+2
    doc.setFont(F_BODY,'normal')
    doc.line(8+lw, y+0.8, 110, y+0.8)
    if (s.value) { doc.text(s.value, 8+lw+1, y-0.2) }
  })

  // Footer
  doc.setFontSize(5); doc.setTextColor(...MG); doc.setFont(F_BODY,'normal')
  doc.text(`REVIX · Sistema de Inspeccion de Extintores · ${new Date().toLocaleString('es-CO')}`, W/2, H-6, {align:'center'})

  return doc
}
