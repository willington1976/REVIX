#!/usr/bin/env node
// Verifica en el emulador el resultado de la migración airports -> organizations.
import { requireEmulator } from './emu-env.mjs'
import { AIRPORT_SEED } from './migrate-airports-to-orgs.mjs'

const project = requireEmulator('verify-emulator')
const { initializeApp } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
initializeApp({ projectId: project })
const db = getFirestore()

let failures = 0
const check = (ok, text) => { console.log(`  ${ok ? '✓' : '✗'} ${text}`); if (!ok) failures++ }
const org = db.collection('organizations').doc('EYP')

console.log(`\nVerificación de la migración (emulador ${project})`)
const o = await org.get()
check(o.exists, 'organizations/EYP existe')
const od = o.data() || {}
check(od.name === 'El Yopal', `name = "${od.name}" (desde airportName de los usuarios)`)
check(od.sector === AIRPORT_SEED.sector, `sector = ${od.sector}`)
check(od.formCode === 'MSER 5.0-12-006' && od.formVersion === '04' && od.formApprovalDate === '29/11/2022', `formCode/formVersion/formApprovalDate = ${od.formCode} / ${od.formVersion} / ${od.formApprovalDate}`)
check(JSON.stringify(od.signatureLabels) === JSON.stringify(AIRPORT_SEED.signatureLabels), `signatureLabels = ${JSON.stringify(od.signatureLabels)}`)
check(od.active === true && !!od.createdAt && od.migratedFrom === 'airports/EYP', 'active=true, createdAt y migratedFrom')

const site = (await org.collection('sites').doc('principal').get()).data() || {}
check(site.name === 'Sede principal' && site.active === true, `sites/principal "${site.name}" activa`)
check(JSON.stringify(site.zones) === JSON.stringify(AIRPORT_SEED.site.zones), `zonas (${(site.zones || []).length}): ${(site.zones || []).join(', ')}`)

const exts = await org.collection('extinguishers').get()
check(exts.size === 6, `extinguishers: ${exts.size}/6`)
check(exts.docs.every(d => d.data().siteId === 'principal'), 'todos los extintores con siteId = principal')
const reps = await org.collection('reports').get()
check(reps.size === 2, `reports: ${reps.size}/2`)
check(reps.docs.every(d => d.data().siteId === 'principal' && d.data().airportName === 'El Yopal'), 'informes con siteId = principal y airportName conservado')
const draft = await org.collection('drafts').doc('current').get()
check(draft.exists, 'drafts/current copiado')

const users = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() }))
const eyp = users.filter(u => u.role !== 'superadmin')
check(eyp.length === 2 && eyp.every(u => u.orgId === 'EYP' && u.airportCode === 'EYP'), 'admin e inspector: orgId = EYP y airportCode conservado')
const sa = users.find(u => u.role === 'superadmin')
check(sa && !sa.orgId, 'superadmin sin orgId')

const src = await db.collection('airports').doc('EYP').collection('extinguishers').get()
const srcRep = await db.collection('airports').doc('EYP').collection('reports').get()
check(src.size === 6 && srcRep.size === 2, 'datos de origen (airports/EYP) intactos')

console.log(failures ? `\n✗ ${failures} comprobaciones fallaron\n` : '\n✓ Migración verificada\n')
process.exit(failures ? 1 : 0)
