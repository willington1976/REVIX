#!/usr/bin/env node
// Migración: airports/{code}  ->  organizations/{code}  (modelo multiempresa de REVIX)
//
//   node scripts/migrate-airports-to-orgs.mjs                 # dry-run (por defecto): solo imprime
//   node scripts/migrate-airports-to-orgs.mjs --apply         # escribe
//   node scripts/migrate-airports-to-orgs.mjs --only=EYP,BOG  # limita a esos aeropuertos
//
// Credenciales (variable de entorno, nunca en el repo), la primera que exista:
//   FIREBASE_SERVICE_ACCOUNT   JSON de la service account, o ruta al archivo .json
//   GOOGLE_APPLICATION_CREDENTIALS   ruta al .json (variable estándar de Google)
//
// Garantías:
//   · NUNCA borra datos de origen (airports/** y users.airportCode se conservan).
//   · NUNCA sobrescribe: si el documento destino ya existe, se omite (re-ejecutar es seguro).
//   · users: solo agrega `orgId` cuando falta; no toca a los superadmin.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// ── Valores que se siembran para cada aeropuerto migrado ─────────────────────
// Salen del código anterior (git show 9410a56): encabezado de generatePDF.js y
// lista de zonas de ExtinguisherForm/ExtinguisherDetail (sin "Otro", que es texto libre).
export const AIRPORT_SEED = {
  sector: 'Aeropuerto',
  formCode: 'MSER 5.0-12-006',
  formVersion: '04',
  formApprovalDate: '29/11/2022',
  // Etiquetas originales de las firmas (generatePDF.js @ 9410a56): tres líneas de firma y el título de la columna
  signatureLabels: {
    inspector: 'Bombero Inspector',
    responsable: 'Oficial de Servicio',
    supervisor: 'Lider de Estacion',
    column: 'FIRMA BOMBERO\nQUE EFECTUO\nLA REVISION',
  },
  site: {
    id: 'principal',
    name: 'Sede principal',
    address: '',
    active: true,
    zones: [
      'Terminal Nacional', 'Terminal Internacional', 'Sala de Pasajeros', 'Pasillos',
      'Servicios Médicos', 'Torre de Control', 'Área de Rampa', 'Hangares', 'Bomberos/BAE',
    ],
  },
}

export function parseArgs(argv) {
  const args = { apply: false, only: null }
  for (const a of argv) {
    if (a === '--apply') args.apply = true
    else if (a === '--dry-run') args.apply = false
    else if (a.startsWith('--only=')) args.only = a.slice(7).split(',').map(s => s.trim()).filter(Boolean)
    else throw new Error(`Argumento desconocido: ${a}`)
  }
  return args
}

// Nombre de la organización: spec = el código. Si los usuarios del aeropuerto guardan
// airportName (p. ej. "El Yopal") se usa el más frecuente, para no degradar el PDF a "EYP".
export function pickOrgName(code, users) {
  const counts = new Map()
  for (const u of users) {
    const n = (u.airportName || '').trim()
    if (n) counts.set(n, (counts.get(n) || 0) + 1)
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return best ? { name: best[0], source: 'users.airportName' } : { name: code, source: 'código' }
}

// ¿Qué hacer con el usuario? -> { action: 'set' | 'skip', reason }
export function planUserUpdate(u) {
  if (u.role === 'superadmin') return { action: 'skip', reason: 'superadmin (sin organización propia)' }
  if (!u.airportCode) return { action: 'skip', reason: 'sin airportCode' }
  if (u.orgId === u.airportCode) return { action: 'skip', reason: 'ya migrado' }
  if (u.orgId) return { action: 'skip', reason: `orgId distinto (${u.orgId}); no se modifica` }
  return { action: 'set', reason: '' }
}

// ── Ejecución ────────────────────────────────────────────────────────────────
function loadCredential() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) return null
  const text = raw.trim().startsWith('{') ? raw : readFileSync(raw, 'utf8')
  return JSON.parse(text)
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

async function existingIds(db, refs) {
  const found = new Set()
  for (const part of chunk(refs, 300)) {
    const snaps = await db.getAll(...part)
    snaps.forEach(s => { if (s.exists) found.add(s.ref.path) })
  }
  return found
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const { initializeApp, cert, applicationDefault } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')

  // Contra el emulador (FIRESTORE_EMULATOR_HOST) no hacen falta credenciales: es el mismo script real.
  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  let target
  if (emulator) {
    const projectId = process.env.GCLOUD_PROJECT || 'demo-revix'
    initializeApp({ projectId })
    target = `EMULADOR ${emulator} (proyecto ${projectId})`
  } else {
    const cred = loadCredential()
    if (!cred && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      throw new Error('Define FIREBASE_SERVICE_ACCOUNT (JSON o ruta) o GOOGLE_APPLICATION_CREDENTIALS.')
    }
    initializeApp({ credential: cred ? cert(cred) : applicationDefault() })
    target = `PRODUCCIÓN (proyecto ${cred?.project_id || 'según GOOGLE_APPLICATION_CREDENTIALS'})`
  }
  const db = getFirestore()

  console.log(`\nREVIX · migración airports -> organizations · destino: ${target}`)
  console.log(`modo: ${args.apply ? 'APPLY (escribe)' : 'DRY-RUN (no escribe)'}\n`)
  console.log('Valores que se sembrarán en cada organización migrada:')
  console.log(JSON.stringify({ ...AIRPORT_SEED, site: { ...AIRPORT_SEED.site } }, null, 2))
  console.log('  name           = airportName más frecuente de sus usuarios, o el código')
  console.log('  createdAt      = hora del servidor · active = true · migratedFrom = "airports/{code}"\n')

  // 1) Usuarios y códigos de aeropuerto (la colección puede tener subcolecciones sin documento padre)
  const usersSnap = await db.collection('users').get()
  const users = usersSnap.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() }))
  const airportRefs = await db.collection('airports').listDocuments()
  let codes = [...new Set([...airportRefs.map(r => r.id), ...users.filter(u => u.airportCode && u.role !== 'superadmin').map(u => u.airportCode)])].sort()
  if (args.only) codes = codes.filter(c => args.only.includes(c))
  console.log(`Aeropuertos a migrar: ${codes.length} -> ${codes.join(', ') || '(ninguno)'}\n`)

  const writer = args.apply ? db.bulkWriter() : null
  let writeErrors = 0
  if (writer) writer.onWriteError(err => { writeErrors++; console.error('  ✗ error de escritura:', err.documentRef?.path, err.message); return false })

  const totals = { orgs: 0, sites: 0, copied: 0, skipped: 0, users: 0 }

  for (const code of codes) {
    const airportUsers = users.filter(u => u.airportCode === code)
    const { name, source } = pickOrgName(code, airportUsers)
    const orgRef = db.collection('organizations').doc(code)
    const siteRef = orgRef.collection('sites').doc(AIRPORT_SEED.site.id)

    const [orgExists, siteExists] = await Promise.all([orgRef.get().then(s => s.exists), siteRef.get().then(s => s.exists)])
    console.log(`── ${code}  "${name}" (nombre desde ${source})`)
    console.log(`   organizations/${code}: ${orgExists ? 'ya existe, se conserva' : 'se crea'} · sites/principal: ${siteExists ? 'ya existe, se conserva' : 'se crea'}`)

    if (!orgExists) {
      totals.orgs++
      writer?.create(orgRef, {
        name, sector: AIRPORT_SEED.sector, active: true,
        formCode: AIRPORT_SEED.formCode, formVersion: AIRPORT_SEED.formVersion, formApprovalDate: AIRPORT_SEED.formApprovalDate,
        signatureLabels: AIRPORT_SEED.signatureLabels,
        migratedFrom: `airports/${code}`, createdAt: FieldValue.serverTimestamp(),
      })
    }
    if (!siteExists) {
      totals.sites++
      const { id: _id, ...site } = AIRPORT_SEED.site
      writer?.create(siteRef, site)
    }

    // 2) Subcolecciones: extinguishers y reports (+ siteId), drafts y cualquier otra tal cual
    const airportRef = db.collection('airports').doc(code)
    const subcols = await airportRef.listCollections()
    for (const sub of subcols) {
      const docs = (await sub.get()).docs
      const destRefs = docs.map(d => orgRef.collection(sub.id).doc(d.id))
      const present = await existingIds(db, destRefs)
      let toCopy = 0, skipped = 0
      docs.forEach((d, i) => {
        if (present.has(destRefs[i].path)) { skipped++; return }
        toCopy++
        const data = (sub.id === 'extinguishers' || sub.id === 'reports') ? { ...d.data(), siteId: AIRPORT_SEED.site.id } : d.data()
        writer?.create(destRefs[i], data)
      })
      const note = sub.id === 'extinguishers' || sub.id === 'reports' ? ' (+ siteId=principal)' : (['drafts'].includes(sub.id) ? '' : '  ⚠ subcolección no esperada, copiada tal cual')
      console.log(`   ${sub.id.padEnd(14)} origen: ${String(docs.length).padStart(4)} · ${args.apply ? 'copiados' : 'a copiar'}: ${String(toCopy).padStart(4)} · ya existían: ${skipped}${note}`)
      totals.copied += toCopy; totals.skipped += skipped
    }
    if (subcols.length === 0) console.log('   (sin subcolecciones)')

    // 3) Usuarios: orgId = airportCode (airportCode NO se borra)
    const plans = airportUsers.map(u => ({ u, ...planUserUpdate(u) }))
    const toSet = plans.filter(p => p.action === 'set')
    toSet.forEach(p => writer?.update(p.u.ref, { orgId: code }))
    totals.users += toSet.length
    console.log(`   users          con airportCode: ${airportUsers.length} · ${args.apply ? 'actualizados' : 'a actualizar'} (orgId): ${toSet.length}`)
    plans.filter(p => p.action === 'skip' && p.reason !== 'ya migrado').forEach(p => console.log(`      - omitido ${p.u.email || p.u.id}: ${p.reason}`))
  }

  if (writer) await writer.close()

  console.log('\nResumen')
  console.log(`  organizaciones ${args.apply ? 'creadas' : 'a crear'}: ${totals.orgs} · sedes: ${totals.sites}`)
  console.log(`  documentos ${args.apply ? 'copiados' : 'a copiar'}: ${totals.copied} (ya existían: ${totals.skipped})`)
  console.log(`  usuarios ${args.apply ? 'actualizados' : 'a actualizar'}: ${totals.users}`)
  console.log('  Datos de origen: intactos (este script no borra nada).')
  if (!args.apply) console.log('\nDRY-RUN: no se escribió nada. Repite con --apply para aplicar.')
  if (writeErrors) { console.error(`\n${writeErrors} errores de escritura.`); process.exitCode = 1 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => { console.error('\nError:', err.message); process.exit(1) })
}
