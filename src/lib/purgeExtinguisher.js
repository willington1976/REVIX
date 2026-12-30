// Eliminar definitivamente: en el mismo lote se archiva una copia exacta y se borra el extintor.
// Las reglas rechazan una cosa sin la otra. El historial (changes/) se conserva.
import { serverTimestamp, writeBatch } from 'firebase/firestore'

// data: lo guardado tal cual (snap.data()), sin id ni campos añadidos en pantalla.
export function purgeExtinguisher(ref, archiveRef, data, who, reason = '') {
  const batch = writeBatch(ref.firestore)
  batch.set(archiveRef, {
    ...data, purgedBy: who.uid, purgedByName: who.name || 'Usuario', purgedAt: serverTimestamp(),
    ...(reason ? { reason } : {}),
  })
  batch.delete(ref)
  return batch.commit()
}
