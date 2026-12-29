// ÚNICA forma de escribir un extintor desde el navegador: el documento y su registro de cambio
// (extinguishers/{id}/changes/{changeId}) van en el mismo lote; las reglas rechazan lo demás.
// Un lote queda en cola sin conexión y sube entero.
import { collection, deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore'

const same = (a, b) => (a ?? '') === (b ?? '')

// action: 'create' | 'update' | 'delete' | 'restore'. who: { uid, name }.
// Solo se escriben los campos que cambiaron (así el registro siempre los cubre). Sin cambios no escribe.
export function writeExtinguisher(ref, action, before, patch, who, reason = '') {
  const keys = Object.keys(patch).filter(k => !same(before[k], patch[k]))
  if (action === 'update' && !keys.length) return Promise.resolve()
  const changes = Object.fromEntries(keys.filter(k => k !== 'createdAt' && !same(patch[k], ''))
    .map(k => [k, { from: before[k] ?? null, to: patch[k] }]))
  if (action === 'create') delete changes.createdBy

  const log = doc(collection(ref, 'changes'))
  const batch = writeBatch(ref.firestore)
  if (action === 'create') batch.set(ref, { ...patch, lastChangeId: log.id })
  else batch.update(ref, {
    ...Object.fromEntries(keys.map(k => [k, patch[k]])),
    ...(action === 'delete' ? { deletedAt: serverTimestamp(), deletedBy: who.uid } : {}),
    ...(action === 'restore' ? { deletedAt: deleteField(), deletedBy: deleteField() } : {}),
    lastChangeId: log.id, updatedAt: serverTimestamp(),
  })
  batch.set(log, {
    action, by: who.uid, byName: who.name || 'Usuario', at: serverTimestamp(), changes,
    ...(reason ? { reason } : {}),
  })
  return batch.commit()
}
