// Datos extra SOLO en el emulador para las capturas: una organización vacía (estados sin datos).
// Uso: después de emu:seed y emu:migrate -- --apply
import { requireEmulator } from '../../../scripts/emu-env.mjs'

const project = requireEmulator('extra-seed')
const { initializeApp } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
const { getAuth } = await import('firebase-admin/auth')
initializeApp({ projectId: project })
const db = getFirestore()
const org = db.collection('organizations').doc('DEMO')
await org.set({ name: 'Empresa Demo', nit: '900.123.456-7', sector: 'Empresa', city: 'Yopal', active: true, createdAt: new Date() })
await org.collection('sites').doc('principal').set({ name: 'Sede principal', address: '', active: true, zones: [] })
await getAuth().createUser({ uid: 'u-admin-demo', email: 'admin@demo.test', password: 'Revix-test-2026' })
await db.collection('users').doc('u-admin-demo').set({ email: 'admin@demo.test', name: 'Admin Demo', role: 'admin', orgId: 'DEMO', createdAt: new Date().toISOString() })
console.log('✓ organización DEMO vacía')
