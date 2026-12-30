// Gestión de usuarios en el servidor (Admin SDK). Las Cloud Functions de index.js son envoltorios
// finos: toda la lógica y las validaciones viven aquí, y reciben `db` y `auth` por parámetro
// para poder probarlas contra los emuladores.
import { HttpsError } from 'firebase-functions/v2/https'
import { email as toEmail, titleName } from './shared/normalize.js'

export const MIN_PASSWORD = 10
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ROLES = ['inspector', 'admin', 'superadmin']
const denied = (msg = 'No tienes permiso para gestionar usuarios') => new HttpsError('permission-denied', msg)
const str = (v) => (typeof v === 'string' ? v.trim() : '')

// Quién llama: debe estar autenticado, activo y ser admin o superadmin.
export async function getCaller({ db, caller }) {
  if (!caller?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión para continuar')
  const snap = await db.collection('users').doc(caller.uid).get()
  const p = snap.exists ? snap.data() : null
  if (!p || p.active === false || !['admin', 'superadmin'].includes(p.role)) throw denied()
  return { uid: caller.uid, role: p.role, orgId: p.orgId ?? null }
}

// El superadmin opera en cualquier empresa; el admin solo en la suya, y solo si está activa.
async function assertOrgAccess({ db }, who, orgId) {
  if (who.role === 'superadmin') return
  if (!orgId || who.orgId !== orgId) throw denied('Solo puedes gestionar usuarios de tu organización')
  const org = await db.collection('organizations').doc(orgId).get()
  if (!org.exists || org.data().active === false) throw denied('La organización está inactiva')
}

export async function createUserCore({ db, auth, caller, data }) {
  const who = await getCaller({ db, caller })
  const name = titleName(str(data?.name)), email = toEmail(str(data?.email))
  const password = typeof data?.password === 'string' ? data.password : ''
  const role = data?.role
  if (!name || name.length > 120) throw new HttpsError('invalid-argument', 'Escribe el nombre completo')
  if (!EMAIL_RE.test(email)) throw new HttpsError('invalid-argument', 'El correo no es válido')
  if (password.length < MIN_PASSWORD) throw new HttpsError('invalid-argument', `La contraseña debe tener mínimo ${MIN_PASSWORD} caracteres`)
  if (!ROLES.includes(role)) throw new HttpsError('invalid-argument', 'Rol no válido')

  let orgId = null
  if (role === 'superadmin') {
    if (who.role !== 'superadmin') throw denied('Solo un superadmin puede crear otro superadmin')
  } else {
    orgId = str(data?.orgId)
    if (!orgId) throw new HttpsError('invalid-argument', 'Selecciona la organización')
    await assertOrgAccess({ db }, who, orgId)
    const org = await db.collection('organizations').doc(orgId).get()
    if (!org.exists) throw new HttpsError('not-found', 'La organización no existe')
    if (org.data().active === false) throw new HttpsError('failed-precondition', 'La organización está desactivada')
  }

  const { uid, reused } = await createOrReuseAccount({ db, auth, email, password, name })
  try {
    // create() falla si el perfil ya existe: nunca se sobrescribe el de otro
    await db.collection('users').doc(uid).create({
      name, email, role, ...(orgId ? { orgId } : {}), active: true, createdAt: new Date().toISOString(),
    })
  } catch (err) {
    if (!reused) await auth.deleteUser(uid).catch(() => {}) // sin perfil no debe quedar una cuenta huérfana
    throw err
  }
  return { uid }
}

// Crea la cuenta de Auth; si el correo ya existe sin perfil (huérfana), la reutiliza.
async function createOrReuseAccount({ db, auth, email, password, name }) {
  try {
    const rec = await auth.createUser({ email, password, displayName: name })
    return { uid: rec.uid, reused: false }
  } catch (err) {
    if (err.code !== 'auth/email-already-exists') throw new HttpsError('invalid-argument', 'No se pudo crear la cuenta: ' + err.message)
  }
  const { uid } = await auth.getUserByEmail(email)
  if ((await db.collection('users').doc(uid).get()).exists) {
    throw new HttpsError('already-exists', 'Ese correo ya pertenece a un usuario de REVIX')
  }
  await auth.updateUser(uid, { password, displayName: name, disabled: false })
  await auth.revokeRefreshTokens(uid) // quien tuviera la sesión abierta de la cuenta vieja la pierde
  return { uid, reused: true }
}

// Comprueba que quien llama puede actuar sobre el usuario `uid` (desactivar o eliminar).
async function loadManageable({ db, caller, data }) {
  const who = await getCaller({ db, caller })
  const uid = str(data?.uid)
  if (!uid) throw new HttpsError('invalid-argument', 'Falta el usuario')
  if (uid === who.uid) throw new HttpsError('failed-precondition', 'No puedes hacerlo sobre tu propia cuenta')
  const snap = await db.collection('users').doc(uid).get()
  if (!snap.exists) throw new HttpsError('not-found', 'El usuario no existe')
  const target = snap.data()
  if (who.role !== 'superadmin') {
    if (target.role !== 'inspector') throw denied('Solo puedes desactivar o eliminar inspectores de tu organización')
    await assertOrgAccess({ db }, who, target.orgId ?? null)
  }
  return uid
}

export async function setUserDisabledCore({ db, auth, caller, data }) {
  const uid = await loadManageable({ db, caller, data })
  if (typeof data.disabled !== 'boolean') throw new HttpsError('invalid-argument', 'Falta indicar si se desactiva o se activa')
  await setDisabled({ db, auth }, uid, data.disabled)
  // Decisión individual: la reactivación de la organización ya no toca a este usuario.
  await db.collection('users').doc(uid).update({ disabledByOrg: false })
  return { uid, disabled: data.disabled }
}

// Deshabilita o habilita la cuenta y su perfil (también lo usa la desactivación de organizaciones).
export async function setDisabled({ db, auth }, uid, disabled) {
  await auth.updateUser(uid, { disabled })
  if (disabled) await auth.revokeRefreshTokens(uid)
  await db.collection('users').doc(uid).update({ active: !disabled })
}

// Nombres de los usuarios activos de una organización, para elegir firmantes del informe.
// Un inspector no puede leer los perfiles de otros: aquí solo salen uid y nombre.
export async function listSignersCore({ db, caller, data }) {
  if (!caller?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión para continuar')
  const me = (await db.collection('users').doc(caller.uid).get()).data()
  const orgId = str(data?.orgId)
  if (!me || me.active === false || !orgId || !['admin', 'inspector'].includes(me.role) || me.orgId !== orgId) {
    throw denied('Solo puedes ver los usuarios de tu organización')
  }
  const snap = await db.collection('users').where('orgId', '==', orgId).get()
  return snap.docs
    .map(d => ({ uid: d.id, name: str(d.data().name), active: d.data().active, role: d.data().role }))
    .filter(u => u.name && u.active !== false && ['admin', 'inspector'].includes(u.role))
    .map(({ uid, name }) => ({ uid, name }))
}

export async function deleteUserCore({ db, auth, caller, data }) {
  const uid = await loadManageable({ db, caller, data })
  try { await auth.deleteUser(uid) } catch (err) { if (err.code !== 'auth/user-not-found') throw err }
  await db.collection('users').doc(uid).delete()
  return { uid }
}
