// Orden natural por placa (o serial si no hay): Y-1, Y-10, Y-99, Y-100.
const key = (e) => String(e.placa || e.serial || '')
export const byPlaca = (a, b) => key(a).localeCompare(key(b), 'es', { numeric: true })
