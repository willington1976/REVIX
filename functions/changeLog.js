// Registro de cambio de un extintor escrito por una function (el Admin SDK no pasa por las reglas).
// Va en el MISMO lote que la escritura; devuelve el id para guardarlo en lastChangeId.
export function logChange(batch, extRef, record) {
  const ref = extRef.collection('changes').doc()
  batch.create(ref, record)
  return ref.id
}

export const diff = (snap, fields) =>
  Object.fromEntries(Object.entries(fields).map(([k, to]) => [k, { from: snap.data()[k] ?? null, to }]))
