// Importación de inventario desde la plantilla de Excel. SOLO CREA extintores nuevos: nunca actualiza
// ni borra los existentes (deshacer borra únicamente los de su propio importId). Los informes,
// borradores y perfiles solo se leen; las plantillas oficiales no se tocan.
// `fv` es FieldValue: se inyecta para que coincida con el SDK de `db` (ver las pruebas).
import { HttpsError } from 'firebase-functions/v2/https'
import { code, freeText, matchKey, properName } from './shared/normalize.js'
import { MAX_HYDRO_YEARS, UNITS, findAgent, findHomologation, findUnit, parseHydro, suggestedHydroYears } from './shared/catalog.js'
import { capacityWarnings, parseCapacity } from './shared/capacityRules.js'
import { todayKey } from './shared/dates.js'
import { logChange } from './changeLog.js'

export const MAX_ROWS = 1000
export const UNDO_HOURS = 72
const BATCH = 250 // operaciones por lote; un extintor son dos escrituras (él y su registro)
const RUNNING_MINUTES = 10 // una importación "en curso" más vieja que esto se cortó
const MAX_LENGTH = { sede: 80, zone: 80, exactLocation: 200, serial: 60, placa: 60, type: 40, capacity: 10 }
const DATE_FIELDS = ['expiryDate', 'lastRecharge', 'lastHydroTest']

const invalid = (msg) => new HttpsError('invalid-argument', msg)
const blocked = (msg) => new HttpsError('failed-precondition', msg)
const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')

// Superadmin, o admin activo de ESA organización (y con la organización activa).
async function authorize({ db, caller, data }) {
  if (!caller?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión para continuar')
  const me = (await db.collection('users').doc(caller.uid).get()).data()
  const orgId = str(data?.orgId)
  const denied = new HttpsError('permission-denied', 'No tienes permiso para importar en esta organización')
  if (!me || me.active === false || !['admin', 'superadmin'].includes(me.role)) throw denied
  if (!orgId || orgId.includes('/') || (me.role === 'admin' && me.orgId !== orgId)) throw denied
  const org = await db.collection('organizations').doc(orgId).get()
  if (!org.exists) throw new HttpsError('not-found', 'La organización no existe')
  if (me.role === 'admin' && org.data().active === false) throw blocked('La organización está inactiva')
  return { uid: caller.uid, name: me.name || 'admin', org: org.ref }
}

// 'aaaa-mm-dd' o 'dd/mm/aaaa' -> 'aaaa-mm-dd' (día de calendario, sin zonas). null si no existe.
function parseDate(value) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value)
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  const [y, mo, d] = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : []
  const t = new Date(Date.UTC(y, mo - 1, d))
  return y >= 1950 && y <= 2100 && t.getUTCMonth() === mo - 1 && t.getUTCDate() === Number(d)
    ? t.toISOString().slice(0, 10) : null
}

// Campos obligatorios, iguales a los que exige el formulario manual: serial, zona, ubicación exacta, tipo,
// capacidad y sede.
function validateRow(raw, sites) {
  const errors = []
  const fail = (field, message) => errors.push({ field, message })
  const v = {}
  for (const k of ['sede', 'zone', 'exactLocation', 'serial', 'placa', 'type', 'capacity', 'capacityUnit', 'hydroIntervalYears', 'homolograma', ...DATE_FIELDS]) v[k] = str(raw?.[k])
  for (const [k, max] of Object.entries(MAX_LENGTH)) if (v[k].length > max) fail(k, `Máximo ${max} caracteres`)

  const data = { serial: code(v.serial), placa: code(v.placa), zone: properName(v.zone), exactLocation: freeText(v.exactLocation) }
  if (!data.serial) fail('serial', 'Campo obligatorio')
  if (!data.zone) fail('zone', 'Campo obligatorio')
  if (!data.exactLocation) fail('exactLocation', 'Campo obligatorio')

  const agent = findAgent(v.type)
  data.type = agent?.code
  if (!data.type) fail('type', v.type ? 'Tipo no permitido: usa la lista' : 'Campo obligatorio')

  data.capacityUnit = v.capacityUnit ? findUnit(v.capacityUnit)?.code : 'kg'
  if (!data.capacityUnit) fail('capacityUnit', `Unidad no permitida: ${UNITS.map(u => u.code).join(', ')}`)

  const parsed = parseCapacity(v.capacity, data.capacityUnit)
  if (!v.capacity) fail('capacity', 'Campo obligatorio')
  else if (parsed.error) fail('capacity', parsed.error)
  data.capacity = parsed.value ?? v.capacity

  for (const k of DATE_FIELDS) {
    data[k] = v[k] ? parseDate(v[k]) : ''
    if (data[k] === null) fail(k, 'Fecha no válida (dd/mm/aaaa)')
  }

  // Coherencia de fechas: 'aaaa-mm-dd' se compara como texto; "hoy" es el de APP_TIMEZONE.
  const today = todayKey()
  for (const k of ['lastRecharge', 'lastHydroTest']) if (data[k] > today) fail(k, 'No puede ser posterior a hoy')
  if (data.expiryDate && data.lastRecharge && data.expiryDate <= data.lastRecharge) fail('expiryDate', 'Debe ser posterior a la última recarga')

  // Vacío: el sugerido por el agente. La familia PQS no tiene sugerido y hay que elegir.
  const years = v.hydroIntervalYears ? parseHydro(v.hydroIntervalYears) : agent ? suggestedHydroYears(agent.code) : null
  if (years === null && v.hydroIntervalYears) fail('hydroIntervalYears', `Escribe los años (1 a ${MAX_HYDRO_YEARS}) o "No aplica"`)
  else if (years === null && agent) fail('hydroIntervalYears', `Obligatorio para ${agent.label}: elige 5 años, 12 años o No aplica`)
  data.hydroIntervalYears = years

  data.homolograma = v.homolograma ? findHomologation(v.homolograma)?.code : ''
  if (data.homolograma === undefined) fail('homolograma', 'Valor no permitido: usa la lista')

  // La sede debe existir: no se crean sedes.
  data.siteId = ''
  let site = null
  if (sites.length) {
    const found = v.sede ? sites.filter(s => matchKey(s.name) === matchKey(v.sede)) : sites
    if (found.length === 1) site = found[0]
    else if (!v.sede) fail('sede', 'Falta la sede')
    else fail('sede', found.length ? `Hay varias sedes llamadas "${v.sede}"` : `La sede "${v.sede}" no existe o está inactiva`)
    data.siteId = site?.id ?? ''
  } else if (v.sede) fail('sede', `La sede "${v.sede}" no existe`)

  return { data, site, errors }
}

// Valida todas las filas contra el inventario y las sedes. No escribe nada.
async function validate(org, rows) {
  const [siteSnap, extSnap] = await Promise.all([org.collection('sites').get(), org.collection('extinguishers').get()])
  const allSites = siteSnap.docs.map(d => ({ id: d.id, ...d.data() }))
  const sites = allSites.filter(s => s.active !== false)
  if (allSites.length && !sites.length) throw blocked('La organización no tiene sedes activas')

  const parsed = rows.map((raw, index) => ({ index, row: Number(raw?.row) || index + 2, ...validateRow(raw, sites) }))

  for (const field of ['serial', 'placa']) {
    const keys = (docs) => new Set(docs.map(d => matchKey(d.data()[field])).filter(Boolean))
    const existing = keys(extSnap.docs)
    const removed = keys(extSnap.docs.filter(d => d.data().deleted === true))
    const inFile = new Map()
    for (const p of parsed) {
      const key = matchKey(p.data[field])
      if (key) inFile.set(key, [...(inFile.get(key) || []), p])
    }
    for (const [key, same] of inFile) {
      for (const p of same) {
        const add = (message) => p.errors.push({ field, message, duplicate: true, value: p.data[field] })
        if (same.length > 1) add(`Repetido en el archivo (filas ${same.map(x => x.row).join(', ')})`)
        if (removed.has(key)) add(`Existe un extintor eliminado con ${field === 'serial' ? 'este serial' : 'esta placa'}; pide al admin que lo restaure`)
        else if (existing.has(key)) add('Ya existe en el inventario')
      }
    }
  }

  const valid = parsed.filter(p => !p.errors.length)
  // Una zona que ya existe conserva su escritura; la nueva se escribe como apareció la primera vez.
  const known = new Map(sites.map(s => [s.id, new Map((s.zones || []).map(z => [matchKey(z), z]))]))
  const newZones = []
  for (const { data, site } of valid) {
    if (!site) continue
    const zones = known.get(site.id), key = matchKey(data.zone)
    if (zones.has(key)) data.zone = zones.get(key)
    else {
      zones.set(key, data.zone)
      if (key !== matchKey('Otro')) newZones.push({ siteId: site.id, site: site.name || '', zone: data.zone })
    }
  }
  const errors = parsed.flatMap(p => p.errors.map(e => ({ row: p.row, ...e })))
  // Avisos: no bloquean, y solo de las filas que sí se importan.
  const warnings = valid.flatMap(p => capacityWarnings(p.data.type, p.data.capacity, p.data.capacityUnit).map(w => ({ row: p.row, ...w })))
  return { valid, errors, warnings, newZones, invalidRows: parsed.length - valid.length }
}

const summary = (importId, rec) => ({ importId, created: rec.created, withErrors: rec.withErrors, zonesCreated: rec.zonesCreated })

async function commitInChunks(db, ops) {
  for (let i = 0; i < ops.length; i += BATCH) {
    const batch = db.batch()
    ops.slice(i, i + BATCH).forEach(op => op(batch))
    await batch.commit()
  }
}

export async function importExtinguishersCore({ db, fv, caller, data }) {
  const who = await authorize({ db, caller, data })
  const rows = data?.rows
  if (!Array.isArray(rows) || !rows.length) throw invalid('El archivo no tiene filas para importar')
  if (rows.length > MAX_ROWS) throw invalid(`Máximo ${MAX_ROWS} filas por archivo`)

  if (data.mode !== 'confirm') {
    const r = await validate(who.org, rows)
    return { dryRun: true, ready: r.valid.length, withErrors: r.invalidRows, errors: r.errors, warnings: r.warnings, newZones: r.newZones }
  }

  const importId = str(data.importId)
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(importId)) throw invalid('Identificador de importación no válido')
  const record = who.org.collection('imports').doc(importId)
  try {
    // create() reserva el importId: dos llamadas iguales no pueden escribir a la vez.
    await record.create({
      status: 'running', uid: who.uid, userName: who.name, createdAt: fv.serverTimestamp(),
      fileName: str(data.fileName).slice(0, 120), total: rows.length, created: 0, withErrors: 0, zonesCreated: [],
    })
  } catch (err) {
    if (err.code !== 6) throw err // 6 = ALREADY_EXISTS
    const rec = (await record.get()).data()
    if (rec.status === 'done') return summary(importId, rec)
    throw blocked('Esta importación ya se intentó. Si no terminó, deshazla en "Últimas importaciones" y sube el archivo de nuevo.')
  }

  // Se valida aquí, justo antes de escribir, contra el inventario de este momento.
  // shortcut: dos importaciones DISTINTAS simultáneas podrían cruzarse; si pasa, agregar un candado por organización.
  let wrote = false
  try {
    const r = await validate(who.org, rows)
    if (!r.valid.length) throw blocked('No hay filas válidas para importar')
    const result = { created: r.valid.length, withErrors: r.invalidRows, zonesCreated: r.newZones }
    const bySite = Map.groupBy(r.newZones, z => z.siteId)
    wrote = true
    await commitInChunks(db, [
      (b) => b.update(record, { zonesCreated: r.newZones, withErrors: r.invalidRows }),
      ...[...bySite].map(([siteId, zones]) => (b) =>
        b.update(who.org.collection('sites').doc(siteId), { zones: fv.arrayUnion(...zones.map(z => z.zone)) })),
      // Mismos campos que ExtinguisherForm, más importId.
      ...r.valid.map(({ index, data: ext }) => (b) => {
        const ref = who.org.collection('extinguishers').doc(`${importId}_${index}`)
        const lastChangeId = logChange(b, ref, {
          action: 'create', by: who.uid, byName: 'Sistema: importación', at: fv.serverTimestamp(),
          changes: Object.fromEntries(Object.entries(ext).filter(([, v]) => v !== '').map(([k, v]) => [k, { from: null, to: v }])),
        })
        b.create(ref, { ...ext, createdAt: fv.serverTimestamp(), createdBy: who.name, active: true, importId, lastChangeId })
      }),
    ])
    await record.update({ status: 'done', ...result })
    return summary(importId, result)
  } catch (err) {
    // Sin escrituras no queda rastro; a medias queda "failed" para poder deshacerla.
    await (wrote ? record.update({ status: 'failed' }) : record.delete())
    throw err
  }
}

export async function undoImportCore({ db, fv, caller, data }) {
  const who = await authorize({ db, caller, data })
  const importId = str(data?.importId)
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(importId)) throw invalid('Identificador de importación no válido')
  const record = who.org.collection('imports').doc(importId)
  const snap = await record.get()
  if (!snap.exists) throw new HttpsError('not-found', 'La importación no existe')
  const rec = snap.data()
  if (rec.status === 'undone') throw blocked('Esa importación ya se deshizo')
  const age = Date.now() - rec.createdAt.toMillis()
  if (rec.status === 'running' && age < RUNNING_MINUTES * 60_000) throw blocked('La importación todavía está en curso')
  if (age > UNDO_HOURS * 3_600_000) throw blocked(`Solo se puede deshacer dentro de las ${UNDO_HOURS} horas siguientes`)

  const [all, reports, drafts] = await Promise.all([
    who.org.collection('extinguishers').get(),
    who.org.collection('reports').where('createdAt', '>=', rec.createdAt).get(), // antes no existían
    who.org.collection('drafts').get(),
  ])
  const mine = all.docs.filter(d => d.data().importId === importId)
  const ids = new Set(), serials = new Set()
  for (const d of [...reports.docs, ...drafts.docs]) {
    const { items = [], inspected = [], omitidos = [] } = d.data()
    for (const x of [...items, ...inspected]) ids.add(x.extinguisherId)
    for (const x of omitidos) serials.add(matchKey(x.serial)) // los omitidos no guardan el id
  }
  const used = mine.filter(d => ids.has(d.id) || serials.has(matchKey(d.data().serial)))
  if (used.length) {
    const names = used.slice(0, 5).map(d => d.data().placa || d.data().serial).join(', ')
    throw blocked(`No se borró nada: ${used.length} de estos extintores ya tienen inspecciones o informes (${names}${used.length > 5 ? '…' : ''}).`)
  }

  const gone = new Set(mine.map(d => d.id))
  const keep = all.docs.filter(d => !gone.has(d.id)).map(d => d.data())
  const unused = (rec.zonesCreated || []).filter(z => !keep.some(e => e.siteId === z.siteId && matchKey(e.zone) === matchKey(z.zone)))
  const sites = new Set((await who.org.collection('sites').get()).docs.map(d => d.id))
  const bySite = Map.groupBy(unused.filter(z => sites.has(z.siteId)), z => z.siteId)
  await commitInChunks(db, [
    ...mine.map(d => (b) => {
      logChange(b, d.ref, { action: 'delete', by: who.uid, byName: 'Sistema: deshacer importación', at: fv.serverTimestamp(), changes: {} })
      b.delete(d.ref)
    }),
    ...[...bySite].map(([siteId, zones]) => (b) =>
      b.update(who.org.collection('sites').doc(siteId), { zones: fv.arrayRemove(...zones.map(z => z.zone)) })),
    (b) => b.update(record, { status: 'undone', undoneAt: fv.serverTimestamp(), undoneBy: who.name }),
  ])
  return { importId, removed: mine.length }
}
