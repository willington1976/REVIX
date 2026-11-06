// Avisos breves no bloqueantes (reemplazan al alert() en los flujos offline).
const listeners = new Set()
export function onToast(cb) { listeners.add(cb); return () => listeners.delete(cb) }
export function toast(message, { ms = 4000 } = {}) { listeners.forEach(cb => cb({ message, ms })) }
