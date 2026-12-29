// Normaliza la escritura de los datos que ya existen (solo superadmin). Por defecto SIMULA.
// Nunca lee ni escribe `reports` (inmutables) ni `formatTemplates` (textos del formato oficial).
import { HttpsError } from 'firebase-functions/v2/https'
import { diff, logChange } from './changeLog.js'
import { code, freeText, matchKey, nit, properName, titleName } from './shared/normalize.js'

const ORG_FIELDS = { stationLeader: titleName, icaoCode: code, nit }
const SITE_FIELDS = { name: properName, address: freeText }
const EXT_FIELDS = { serial: code, placa: code, zone: properName, exactLocation: freeText }
const UNIQUE = { serial: 'serial', placa: 'placa' }
const BATCH = 200 // documentos por lote; un extintor son dos escrituras (él y su registro)

export async function normalizeOrgDataCore({ db, caller, data }) {
  if (!caller?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión para continuar')
  const me = (await db.collection('users').doc(caller.uid).get()).data()
  if (!me || me.active === false || me.role !== 'superadmin') throw new HttpsError('permission-denied', 'Solo un superadmin puede normalizar los datos')
  const apply = data?.apply === true

  const changes = [], conflicts = []
  const writes = new Map() // ruta -> { snap, fields }
  const write = (snap, field, value) => {
    const w = writes.get(snap.ref.path) || { snap, fields: {} }
    w.fields[field] = value
    writes.set(snap.ref.path, w)
  }
  // Devuelve la fila propuesta, o null si el valor ya está bien escrito.
  const propose = (info, field, from, fn) => {
    if (typeof from !== 'string') return null
    const to = fn(from)
    return to === from ? null : { ...info, field, from, to }
  }
  const scan = (info, snap, fields) => {
    for (const [field, fn] of Object.entries(fields)) {
      const row = propose(info, field, snap.data()[field], fn)
      if (row) { changes.push(row); write(snap, field, row.to) }
    }
  }

  const orgs = (await db.collection('organizations').get()).docs
  const orgName = new Map(orgs.map(o => [o.id, properName(o.data().name) || 'Organización sin nombre']))

  for (const u of (await db.collection('users').get()).docs) {
    const { orgId = null, email = '' } = u.data()
    scan({ orgId, orgName: orgName.get(orgId) || 'Plataforma', collection: 'users', label: email }, u, { name: titleName })
  }

  for (const org of orgs) {
    const info = (collection, label) => ({ orgId: org.id, orgName: orgName.get(org.id), collection, label })
    scan(info('organizations', orgName.get(org.id)), org, ORG_FIELDS)

    for (const site of (await org.ref.collection('sites').get()).docs) {
      const at = info('sites', site.data().name || 'Sede sin nombre')
      scan(at, site, SITE_FIELDS)
      const zones = site.data().zones
      if (!Array.isArray(zones)) continue
      const next = zones.map(z => typeof z === 'string' ? properName(z) : z)
      if (next.every((z, i) => z === zones[i])) continue
      const row = { ...at, field: 'zones', from: zones.join(' · '), to: next.join(' · ') }
      if (new Set(next.map(matchKey)).size !== next.length) conflicts.push({ ...row, reason: 'Quedarían zonas repetidas' })
      else { changes.push(row); write(site, 'zones', next) }
    }

    const extinguishers = (await org.ref.collection('extinguishers').get()).docs
    for (const field of Object.keys(EXT_FIELDS)) {
      const count = new Map()
      if (UNIQUE[field]) for (const e of extinguishers) {
        const key = matchKey(e.data()[field])
        if (key) count.set(key, (count.get(key) || 0) + 1)
      }
      for (const e of extinguishers) {
        const { placa, serial } = e.data()
        const row = propose(info('extinguishers', String(placa || serial || 'Sin placa ni serial')), field, e.data()[field], EXT_FIELDS[field])
        if (!row) continue
        if (count.get(matchKey(row.to)) > 1) conflicts.push({ ...row, reason: `Otro extintor de la organización tiene el mismo ${UNIQUE[field]}` })
        else { changes.push(row); write(e, field, row.to) }
      }
    }
  }

  if (apply) {
    const pending = [...writes.values()]
    for (let i = 0; i < pending.length; i += BATCH) {
      const batch = db.batch()
      // lastUpdateTime: si alguien editó el documento mientras tanto, el lote falla en vez de pisarlo.
      for (const { snap, fields } of pending.slice(i, i + BATCH)) {
        const isExtinguisher = snap.ref.parent.id === 'extinguishers'
        batch.update(snap.ref, isExtinguisher ? { ...fields, lastChangeId: logChange(batch, snap.ref, {
          action: 'update', by: caller.uid, byName: 'Sistema: normalización', at: new Date(), changes: diff(snap, fields),
        }) } : fields, { lastUpdateTime: snap.updateTime })
      }
      await batch.commit()
    }
  }
  return { applied: apply, changes, conflicts }
}
