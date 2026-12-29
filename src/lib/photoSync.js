// Conecta la cola de fotos con Firebase: sube a Storage y actualiza el campo de URL del documento.
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { doc, getDoc } from 'firebase/firestore'
import { db, storage } from '../firebase'
import { processQueue, retryPhoto } from './photoQueue'
import { writeExtinguisher } from './extinguisherWrite'
import { userDoc } from './paths'

export function syncPhotos(uid) {
  if (!uid) return Promise.resolve({ done: 0, failed: 0 })
  return processQueue({
    uid,
    upload: async (entry) => {
      const r = ref(storage, entry.storagePath)
      await uploadBytes(r, entry.blob, { contentType: entry.blob.type || 'image/jpeg' })
      return getDownloadURL(r)
    },
    // Fotos de extintor: guarda la URL en el documento. Fotos de inspección: no hay nada que
    // actualizar (el informe ya guarda la ruta determinista `photoPath`).
    applyUrl: async (entry, url) => {
      if (!entry.target) return
      const target = doc(db, entry.target.docPath)
      const current = await getDoc(target)
      if (!current.exists()) throw new Error('El extintor ya no existe')
      const me = await getDoc(userDoc(uid))
      await writeExtinguisher(target, 'update', current.data(), { [entry.target.field]: url }, { uid, name: me.data()?.name })
    },
  })
}

export async function retryAndSync(id, uid) {
  await retryPhoto(id)
  return syncPhotos(uid)
}

// Sincroniza al abrir la app y cada vez que vuelve la conexión.
export function startPhotoSync(uid) {
  if (!uid) return () => {}
  const run = () => { syncPhotos(uid).catch(err => console.warn('Sincronización de fotos:', err.message)) }
  run()
  window.addEventListener('online', run)
  return () => window.removeEventListener('online', run)
}
