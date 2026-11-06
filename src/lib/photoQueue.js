// Cola persistente de fotos (IndexedDB vía idb-keyval).
// Las fotos NO se suben dentro del flujo de guardado: se encolan y se suben en segundo plano,
// en orden, cuando hay conexión. Así la inspección y su informe nunca dependen de una foto.
//
// Esta capa no conoce Firebase: la subida y la actualización del documento se inyectan
// (ver photoSync.js), lo que permite probarla con fake-indexeddb.
import { createStore, get, set, del, values } from 'idb-keyval'

export const MAX_ATTEMPTS = 3
export const MAX_BYTES = 5 * 1024 * 1024   // 5 MB por foto
export const MAX_SIDE = 1600               // px, lado mayor tras comprimir
export const JPEG_QUALITY = 0.8

let _store
const store = () => (_store ??= createStore('revix-photos', 'queue'))

// ── Observadores (para el indicador visible) ─────────────────
const listeners = new Set()
export function subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb) }
const notify = () => listeners.forEach(cb => { try { cb() } catch { /* un oyente no debe romper la cola */ } })

// ── Compresión en el cliente (canvas, JPEG 0.8, lado máx. 1600 px) ──
export function fitWithin(width, height, maxSide = MAX_SIDE) {
  const k = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.round(width * k), height: Math.round(height * k) }
}

export async function compressImage(file, { maxSide = MAX_SIDE, quality = JPEG_QUALITY } = {}) {
  if (!file?.type?.startsWith('image/')) throw new Error('El archivo no es una imagen')
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { width, height } = fitWithin(bmp.width, bmp.height, maxSide)
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    canvas.getContext('2d').drawImage(bmp, 0, 0, width, height)
    const toBlob = (q) => new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('No se pudo comprimir la foto'))), 'image/jpeg', q))
    let blob = await toBlob(quality)
    if (blob.size > MAX_BYTES) blob = await toBlob(0.6)
    if (blob.size > MAX_BYTES) throw new Error('La foto supera 5 MB incluso comprimida')
    return blob
  } finally { bmp.close?.() }
}

// ── Cola ─────────────────────────────────────────────────────
// entrada: { id, uid, orgId, blob, storagePath, target: {docPath, field} | null,
//            createdAt, attempts, status: 'pending' | 'error', lastError }
export async function enqueuePhoto({ uid, orgId, blob, storagePath, target = null }) {
  if (!blob || blob.size > MAX_BYTES) throw new Error('La foto supera el límite de 5 MB')
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    uid, orgId, blob, storagePath, target,
    createdAt: Date.now(), attempts: 0, status: 'pending', lastError: '',
  }
  await set(entry.id, entry, store())
  notify()
  return entry.id
}

export async function listPhotos() {
  const all = await values(store())
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

export async function pendingSummary(uid) {
  const mine = (await listPhotos()).filter(e => !uid || e.uid === uid)
  return {
    pending: mine.filter(e => e.status !== 'error').length,
    errors: mine.filter(e => e.status === 'error').length,
    items: mine,
  }
}

export async function removePhoto(id) { await del(id, store()); notify() }

let running = false

// Sube en orden las fotos de `uid`. `upload(entry) -> url` y `applyUrl(entry, url)` se inyectan.
// Un fallo cuenta como intento solo si hay conexión; a los 3 intentos la foto queda en 'error'.
export async function processQueue({ uid, upload, applyUrl, isOnline = () => navigator.onLine !== false }) {
  if (running) return { done: 0, failed: 0, skipped: true }
  running = true
  const result = { done: 0, failed: 0, skipped: false }
  try {
    const todo = (await listPhotos()).filter(e => e.uid === uid && e.status !== 'error')
    for (const entry of todo) {
      if (!isOnline()) break
      try {
        const url = await upload(entry)
        if (applyUrl) await applyUrl(entry, url)
        await del(entry.id, store())
        result.done++
      } catch (err) {
        if (!isOnline()) break // se cayó la conexión: no es culpa de la foto
        const attempts = entry.attempts + 1
        await set(entry.id, {
          ...entry, attempts, lastError: err?.message || String(err),
          status: attempts >= MAX_ATTEMPTS ? 'error' : 'pending',
        }, store())
        result.failed++
      }
      notify()
    }
  } finally { running = false; notify() }
  return result
}

// Reintento manual de una foto marcada como error.
export async function retryPhoto(id) {
  const entry = await get(id, store())
  if (!entry) return
  await set(id, { ...entry, attempts: 0, status: 'pending', lastError: '' }, store())
  notify()
}
