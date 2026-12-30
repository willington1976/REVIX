// Desactivar, reactivar y eliminar organizaciones (solo superadmin). Como users.js: la lógica
// recibe db, fv (FieldValue), auth y bucket por parámetro para probarla contra los emuladores.
import { HttpsError } from 'firebase-functions/v2/https'
import { getCaller, setDisabled } from './users.js'

async function superAdmin({ db, caller }) {
  const who = await getCaller({ db, caller })
  if (who.role !== 'superadmin') throw new HttpsError('permission-denied', 'Solo el superadmin puede gestionar organizaciones')
  return who
}

function orgRefOf(db, data) {
  const orgId = typeof data?.orgId === 'string' ? data.orgId.trim() : ''
  // El id arma prefijos de Storage y rutas de borrado: vacío o con "/" alcanzaría otras organizaciones.
  if (!orgId || orgId.includes('/')) throw new HttpsError('invalid-argument', 'Falta la organización')
  return db.collection('organizations').doc(orgId)
}

// Usuarios de la organización, incluidos los aún sin migrar (solo airportCode).
async function orgUsers(db, orgId) {
  const users = db.collection('users')
  const [own, legacy] = await Promise.all([users.where('orgId', '==', orgId).get(), users.where('airportCode', '==', orgId).get()])
  return [...own.docs, ...legacy.docs.filter(d => !d.data().orgId)]
}

// La organización de la plataforma es la que tiene un superadmin; la propia de quien llama, igual.
function assertNotProtected(who, orgId, users) {
  if (who.orgId === orgId || users.some(u => u.id === who.uid || u.data().role === 'superadmin')) {
    throw new HttpsError('failed-precondition', 'No se puede desactivar ni eliminar la organización de la plataforma')
  }
}

async function auditRecord(db, fv, who, action, orgId, orgName, counts) {
  const byName = (await db.collection('users').doc(who.uid).get()).data().name || ''
  return { action, orgId, orgName, counts, by: who.uid, byName, at: fv.serverTimestamp() }
}

export async function setOrganizationActiveCore({ db, fv, auth, caller, data }) {
  const who = await superAdmin({ db, caller })
  const ref = orgRefOf(db, data)
  const { active } = data
  if (typeof active !== 'boolean') throw new HttpsError('invalid-argument', 'Falta indicar si se desactiva o se activa')
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('not-found', 'La organización no existe')
  if (snap.data().status === 'deleting') throw new HttpsError('failed-precondition', 'La organización se está eliminando')
  const users = await orgUsers(db, ref.id)
  if (!active) assertNotProtected(who, ref.id, users)

  let count = 0
  for (const u of users) {
    const p = u.data()
    if (p.role === 'superadmin') continue
    // disabledByOrg marca a quién deshabilitó la desactivación: solo esos se reactivan.
    // Quien ya estaba desactivado individualmente no se marca.
    if (active ? !p.disabledByOrg : (p.active === false && !p.disabledByOrg)) continue
    try {
      if (!active) await u.ref.update({ disabledByOrg: true }) // antes de Auth: un reintento lo retoma
      await setDisabled({ db, auth }, u.id, !active)
      if (active) await u.ref.update({ disabledByOrg: false })
      count++
    } catch (err) {
      if (err.code !== 'auth/user-not-found') throw err // perfil sin cuenta: no hay nada que deshabilitar
    }
  }
  // El estado de la organización cambia al final: si algo falla, el mismo botón reintenta.
  await ref.update(active
    ? { active: true, deactivatedAt: fv.delete(), deactivatedBy: fv.delete() }
    : { active: false, deactivatedAt: fv.serverTimestamp(), deactivatedBy: who.uid })
  await db.collection('platformAudit').add(await auditRecord(db, fv, who,
    active ? 'reactivateOrganization' : 'deactivateOrganization', ref.id, snap.data().name || '', { users: count }))
  return { orgId: ref.id, active, users: count }
}

async function orgCounts(db, bucket, ref, users) {
  const count = async (q) => (await q.count().get()).data().count
  const col = (name) => ref.collection(name)
  const [sites, all, deleted, purged, reports, imports, drafts, [files]] = await Promise.all([
    count(col('sites')), count(col('extinguishers')), count(col('extinguishers').where('deleted', '==', true)),
    count(col('purgedExtinguishers')), count(col('reports')), count(col('imports')), count(col('drafts')),
    bucket.getFiles({ prefix: `organizations/${ref.id}/` }),
  ])
  return { sites, extinguishers: all - deleted, deleted, purged, reports, users: users.filter(u => u.data().role !== 'superadmin').length, imports, drafts, files: files.length }
}

const hasReports = (n) => new HttpsError('failed-precondition',
  `Esta organización tiene ${n} ${n === 1 ? 'informe emitido' : 'informes emitidos'}. Desactívala en lugar de eliminarla`)

export async function deleteOrganizationCore({ db, fv, auth, bucket, caller, data }) {
  const who = await superAdmin({ db, caller })
  const ref = orgRefOf(db, data)
  const mode = data.mode ?? 'summary'
  if (!['summary', 'confirm'].includes(mode)) throw new HttpsError('invalid-argument', 'Modo no válido')
  const audit = db.collection('platformAudit')
  const snap = await ref.get()
  if (!snap.exists) {
    // El documento es lo último que se borra: si ya no está y hubo eliminación, no queda nada pendiente.
    const done = await audit.where('orgId', '==', ref.id).where('action', '==', 'deleteOrganization').limit(1).get()
    if (mode === 'confirm' && !done.empty) return { orgId: ref.id, deleted: true }
    throw new HttpsError('not-found', 'La organización no existe')
  }
  const org = snap.data()
  const users = await orgUsers(db, ref.id)
  assertNotProtected(who, ref.id, users)
  if (mode === 'summary') return { orgId: ref.id, name: org.name || '', counts: await orgCounts(db, bucket, ref, users) }

  if (typeof data.confirmName !== 'string' || data.confirmName.trim() !== String(org.name || '').trim()) {
    throw new HttpsError('invalid-argument', 'El nombre no coincide con el de la organización')
  }

  let auditRef = org.deletionId && audit.doc(org.deletionId)
  if (org.status !== 'deleting') {
    const counts = await orgCounts(db, bucket, ref, users)
    if (counts.reports > 0) throw hasReports(counts.reports)
    auditRef = audit.doc()
    const batch = db.batch()
    batch.set(auditRef, await auditRecord(db, fv, who, 'deleteOrganization', ref.id, org.name || '', counts))
    batch.update(ref, { status: 'deleting', active: false, deletionId: auditRef.id })
    await batch.commit()
    // Con la organización ya inactiva no entran informes nuevos: se vuelve a mirar.
    const late = (await ref.collection('reports').count().get()).data().count
    if (late > 0) {
      await ref.update({ status: fv.delete(), deletionId: fv.delete(), active: org.active !== false })
      await auditRef.delete()
      throw hasReports(late)
    }
  }

  for (const u of await orgUsers(db, ref.id)) {
    if (u.data().role === 'superadmin') continue
    try { await auth.deleteUser(u.id) } catch (err) { if (err.code !== 'auth/user-not-found') throw err }
    await u.ref.delete()
  }
  await bucket.deleteFiles({ prefix: `organizations/${ref.id}/` })
  // La plantilla no se toca; solo deja de constar que esta organización la usa (si no, no se podría borrar).
  if (org.templateId) {
    await db.collection('templateUsage').doc(org.templateId).set({ orgIds: fv.arrayRemove(ref.id) }, { merge: true })
  }
  for (const col of await ref.listCollections()) await db.recursiveDelete(col)
  await ref.delete()
  if (auditRef) await auditRef.set({ completedAt: fv.serverTimestamp() }, { merge: true })
  return { orgId: ref.id, deleted: true }
}

// Sin sesión: al fallar el ingreso con "cuenta deshabilitada", dice si es por la organización.
// No revela nada más (ni si el correo existe).
export async function loginBlockReasonCore({ db, auth, data }) {
  const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : ''
  if (!email) return { reason: null }
  try {
    const account = await auth.getUserByEmail(email)
    if (!account.disabled) return { reason: null }
    const p = (await db.collection('users').doc(account.uid).get()).data()
    const orgId = p?.orgId ?? p?.airportCode
    if (!orgId) return { reason: null }
    const org = await db.collection('organizations').doc(orgId).get()
    return { reason: org.exists && org.data().active === false ? 'org' : null }
  } catch { return { reason: null } }
}
