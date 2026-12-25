// Rechaza si la promesa no termina en `ms` (para que ninguna carga quede girando para siempre).
export function withTimeout(promise, ms = 15000, message = 'La carga tardó demasiado') {
  let timer
  const limit = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(message)), ms) })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}
