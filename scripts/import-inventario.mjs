#!/usr/bin/env node
// Carga un inventario de extintores (JSON) en una organización, REEMPLAZANDO lo que tenía.
//
//   node scripts/import-inventario.mjs <ruta.json>           # simulación (por defecto): no escribe
//   node scripts/import-inventario.mjs <ruta.json> --apply   # borra, escribe, verifica y genera las etiquetas QR
//
// Credenciales: FIREBASE_SERVICE_ACCOUNT (JSON o ruta al .json), nunca en el repo.
// shortcut: organización (EYP), zonas y total fijos para la carga del Alcaraván; parametrizarlos si hay otra carga.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import { findAgent, findHomologation } from '../src/utils/catalog.js'
import { encodeQRPayload } from '../src/utils/qrHelpers.js'

const ORG_ID = 'EYP'
const ORG_NOMBRE = 'Aeropuerto El Alcaraván'
const ORIGEN = 'Importación inventario nov 2026'
const TOTAL = 104
const ZONAS = ['Área restringida', 'Torre de control', 'Administración Aerocivil', 'Grupo SEI',
  'Grupo soporte técnico', 'Área pública', 'Vehículos', 'Antiguo terminal']
const CAMPOS = ['serial', 'placa', 'type', 'capacity', 'capacityUnit', 'zone', 'exactLocation',
  'lastRecharge', 'expiryDate', 'lastHydroTest', 'hydroIntervalYears', 'homolograma']
const BORRAR = ['reports', 'drafts', 'extinguishers']
const FOTOS = ['inspections', 'extinguishers'] // nunca branding/

const porZona = (lista) => Object.fromEntries(ZONAS.map(z => [z, lista.filter(e => e.zone === z).length]))

function leerInventario(ruta) {
  const data = JSON.parse(readFileSync(ruta, 'utf8'))
  assert.equal(data.length, TOTAL, `el JSON debe tener ${TOTAL} registros`)
  assert.equal(new Set(data.map(e => e.serial)).size, TOTAL, 'hay seriales repetidos')
  for (const e of data) {
    for (const c of CAMPOS) assert.ok(c in e, `${e.serial}: falta el campo ${c}`)
    assert.ok(findAgent(e.type), `${e.serial}: type desconocido "${e.type}"`)
    assert.ok(ZONAS.includes(e.zone), `${e.serial}: zona fuera de la lista "${e.zone}"`)
  }
  return data.map(e => ({ ...Object.fromEntries(CAMPOS.map(c => [c, e[c]])), capacity: String(e.capacity),
    type: findAgent(e.type).code, homolograma: findHomologation(e.homolograma)?.code ?? e.homolograma }))
}

// Mismo diseño que la descarga de ExtinguisherForm.jsx (80×80 mm), con el QR en vectores
// y algo más pequeño para que quepa la ubicación exacta.
async function etiquetas(orgId, extintores, destino) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ format: [80, 80], unit: 'mm' })
  const orden = [...extintores].sort((a, b) => a.placa.localeCompare(b.placa, 'es', { numeric: true }))
  orden.forEach((e, i) => {
    if (i) pdf.addPage([80, 80])
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: encodeQRPayload(orgId, e.id), level: 'H' }))
    const celdas = Number(svg.match(/viewBox="0 0 (\d+) /)[1])
    const tramos = [...svg.matchAll(/M(\d+)[ ,](\d+) ?h(\d+)v1H\d+z/g)]
    assert.ok(tramos.length > celdas, 'no se pudo leer el QR generado')
    const lado = 56, m = lado / celdas
    pdf.setFillColor(0, 0, 0)
    for (const [, x, y, w] of tramos) pdf.rect(12 + x * m, 4 + y * m, w * m, m, 'F')
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7)
    pdf.text(e.serial, 40, 64, { align: 'center' })
    pdf.text(e.zone, 40, 68, { align: 'center' })
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(5)
    const lineas = pdf.splitTextToSize(e.exactLocation, 74)
    assert.ok(lineas.length <= 3, `${e.serial}: ubicación demasiado larga para la etiqueta`)
    pdf.text(lineas, 40, 71, { align: 'center' })
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7)
    pdf.text(orgId, 40, 78, { align: 'center' })
  })
  writeFileSync(destino, Buffer.from(pdf.output('arraybuffer')))
  return pdf.getNumberOfPages()
}

async function main() {
  const argv = process.argv.slice(2)
  const apply = argv.includes('--apply')
  const [ruta, ...resto] = argv.filter(a => a !== '--apply')
  assert.ok(ruta && !resto.length, 'uso: import-inventario.mjs <ruta.json> [--apply]')
  const inventario = leerInventario(ruta)

  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
  const { getStorage } = await import('firebase-admin/storage')

  const emulador = process.env.FIRESTORE_EMULATOR_HOST
  let projectId = process.env.GCLOUD_PROJECT || 'demo-revix'
  if (emulador) initializeApp({ projectId })
  else {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
    const cred = raw ? JSON.parse(raw.startsWith('{') ? raw : readFileSync(raw, 'utf8')) : null
    assert.ok(cred, 'define FIREBASE_SERVICE_ACCOUNT (JSON o ruta)')
    projectId = cred.project_id
    initializeApp({ credential: cert(cred) })
  }
  const db = getFirestore()

  // Bucket: sin él no se pueden contar ni borrar las fotos.
  let bucket = getStorage().bucket(`${projectId}.appspot.com`)
  if (!emulador) {
    const nuevo = getStorage().bucket(`${projectId}.firebasestorage.app`)
    if ((await nuevo.exists())[0]) bucket = nuevo
    else assert.ok((await bucket.exists())[0], 'no se encontró el bucket de Storage')
  }

  const fotos = async (orgId) => (await Promise.all(FOTOS.map(async d =>
    (await bucket.getFiles({ prefix: `organizations/${orgId}/${d}/` }))[0]))).flat()
  const contar = async (ref) => {
    const n = { fotos: (await fotos(ref.id)).length }
    for (const c of ['sites', ...BORRAR]) n[c] = (await ref.collection(c).count().get()).data().count
    return n
  }
  const contarOtras = async (orgId) => Object.fromEntries(await Promise.all(
    (await db.collection('organizations').listDocuments()).filter(r => r.id !== orgId)
      .map(async r => [r.id, await contar(r)])))

  console.log(`\nDestino: ${emulador ? `EMULADOR ${emulador}` : 'PRODUCCIÓN'} (${projectId}) · bucket ${bucket.name}`)
  console.log(`Modo: ${apply ? 'APPLY (borra y escribe)' : 'SIMULACIÓN (no escribe)'}\n`)

  // ── Validación previa ──
  const orgRef = db.collection('organizations').doc(ORG_ID)
  assert.equal((await orgRef.get()).get('name'), ORG_NOMBRE, `organizations/${ORG_ID} no es "${ORG_NOMBRE}"`)
  const sedes = (await orgRef.collection('sites').get()).docs
  assert.equal(sedes.length, 1, `la organización debe tener exactamente una sede (tiene ${sedes.length})`)
  const sede = sedes[0]
  console.log(`Organización "${ORG_NOMBRE}": ${orgRef.id}`)
  console.log(`Sede única: ${sede.id} · "${sede.get('name')}"`)
  console.log(`JSON: ${inventario.length} registros, sin seriales repetidos, tipos válidos`)

  // Si la importación ya corrió, repetirla borraría los informes hechos sobre el inventario real.
  const actuales = (await orgRef.collection('extinguishers').get()).docs
  console.log(`Seriales actuales: ${actuales.map(d => d.get('serial')).join(', ') || '(ninguno)'}`)
  const importados = actuales.filter(d => d.get('createdBy') === ORIGEN).length
  assert.equal(importados, 0, `la importación ya corrió (${importados} extintores). No se escribe nada`)

  const antes = await contar(orgRef)
  const otrasAntes = await contarOtras(orgRef.id)
  console.log(`\nSe borrarían: ${antes.extinguishers} extintores, ${antes.reports} informes, ${antes.drafts} borradores, ${antes.fotos} fotos`)
  console.log(`Se crearían: ${inventario.length} extintores`)
  console.table(porZona(inventario))
  console.log(`Zonas de la sede: ${JSON.stringify(sede.get('zones'))}\n             -> ${JSON.stringify(ZONAS)}`)
  console.log('Otras organizaciones (no se tocan):', otrasAntes)

  if (!apply) return console.log('\nSIMULACIÓN: no se escribió nada. Repite con --apply para aplicar.')

  // ── Aplicar ──
  for (const c of BORRAR) await db.recursiveDelete(orgRef.collection(c))
  await Promise.all((await fotos(orgRef.id)).map(f => f.delete()))

  // Un solo lote (105 escrituras): zonas y extintores entran juntos o no entra nada.
  const lote = db.batch()
  lote.update(sede.ref, { zones: ZONAS })
  for (const e of inventario) {
    lote.create(orgRef.collection('extinguishers').doc(), {
      ...e, siteId: sede.id, active: true,
      createdAt: FieldValue.serverTimestamp(), createdBy: ORIGEN,
    })
  }
  await lote.commit()

  // ── Verificación ──
  const creados = (await orgRef.collection('extinguishers').get()).docs.map(d => ({ id: d.id, ...d.data() }))
  const despues = await contar(orgRef)
  const otrasDespues = await contarOtras(orgRef.id)
  console.log('\nVERIFICACIÓN')
  console.log(`Nombre: ${(await orgRef.get()).get('name')}`) // no se modifica
  console.log(`Zonas: ${JSON.stringify((await sede.ref.get()).get('zones'))}`)
  console.log(`Extintores: ${creados.length} · seriales distintos: ${new Set(creados.map(e => e.serial)).size}`)
  console.log(`Informes: ${despues.reports} · borradores: ${despues.drafts} · fotos: ${despues.fotos}`)
  const simulado = porZona(inventario), real = porZona(creados)
  console.table(Object.fromEntries(ZONAS.map(z => [z, { simulacion: simulado[z], real: real[z] }])))
  console.log('Otras organizaciones:', otrasDespues)
  assert.equal(creados.length, TOTAL)
  assert.equal(new Set(creados.map(e => e.serial)).size, TOTAL)
  assert.deepEqual(real, simulado)
  assert.deepEqual([despues.reports, despues.drafts, despues.fotos], [0, 0, 0])
  assert.deepEqual(otrasDespues, otrasAntes, 'cambiaron los conteos de otras organizaciones')
  console.log('Verificación OK: otras organizaciones sin cambios.')

  const pdf = join(dirname(ruta), 'QR_Alcaravan.pdf')
  console.log(`\nEtiquetas: ${pdf} · ${await etiquetas(orgRef.id, creados, pdf)} páginas`)
}

main().catch(err => { console.error('\nError:', err.message); process.exit(1) })
