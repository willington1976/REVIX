// Lleva los extintores ya guardados a los códigos del catálogo (solo superadmin). Por defecto SIMULA.
// Solo lee y escribe `extinguishers`: nunca `reports`, `formatTemplates`, `drafts` ni `users`.
import { HttpsError } from 'firebase-functions/v2/https'
import { findAgent, findHomologation, findUnit, parseHydro } from './shared/catalog.js'
import { properName } from './shared/normalize.js'

const FIELDS = {
  type: (v) => findAgent(v)?.code,
  capacityUnit: (v) => findUnit(v)?.code,
  hydroIntervalYears: (v) => parseHydro(v) ?? undefined,
  homolograma: (v) => findHomologation(v)?.code,
}
const BATCH = 400

export async function migrateCatalogCore({ db, caller, data }) {
  if (!caller?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión para continuar')
  const me = (await db.collection('users').doc(caller.uid).get()).data()
  if (!me || me.active === false || me.role !== 'superadmin') throw new HttpsError('permission-denied', 'Solo un superadmin puede actualizar el catálogo')
  const apply = data?.apply === true

  const changes = [], unknown = [], writes = []
  for (const org of (await db.collection('organizations').get()).docs) {
    const orgName = properName(org.data().name) || 'Organización sin nombre'
    for (const snap of (await org.ref.collection('extinguishers').get()).docs) {
      const ext = snap.data()
      const fields = {}
      for (const [field, convert] of Object.entries(FIELDS)) {
        const from = ext[field]
        if (from === undefined || from === null || from === '') continue
        const to = convert(from)
        if (to === from) continue
        const row = { orgName, label: String(ext.placa || ext.serial || 'Sin placa ni serial'), field, from: String(from) }
        if (to === undefined) unknown.push(row)
        else { changes.push({ ...row, to: String(to) }); fields[field] = to }
      }
      if (Object.keys(fields).length) writes.push({ snap, fields })
    }
  }

  if (apply) {
    for (let i = 0; i < writes.length; i += BATCH) {
      const batch = db.batch()
      // lastUpdateTime: si alguien editó el documento mientras tanto, el lote falla en vez de pisarlo.
      for (const { snap, fields } of writes.slice(i, i + BATCH)) batch.update(snap.ref, fields, { lastUpdateTime: snap.updateTime })
      await batch.commit()
    }
  }
  return { applied: apply, changes, unknown }
}
