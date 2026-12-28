// ÚNICA fuente de las fechas de día y de mes: siempre en hora de Colombia, nunca en UTC ni en la del
// dispositivo (o la del servidor, en las Cloud Functions). Sin imports: se copia a functions/shared/.
// Las marcas de tiempo absolutas (createdAt, savedAt) no pasan por aquí.
export const APP_TIMEZONE = 'America/Bogota'

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

// Día de un instante: 'YYYY-MM-DD'
export const dateKey = (date) => DAY.format(date)
export const todayKey = () => dateKey(new Date())
// Mes de un instante: 'YYYY-MM'
export const monthKey = (date = new Date()) => dateKey(date).slice(0, 7)

export const timeLabel = (date = new Date()) =>
  date.toLocaleTimeString('es-CO', { timeZone: APP_TIMEZONE, hour: '2-digit', minute: '2-digit' })

// Para mostrar: dd/mm/aaaa. Un 'YYYY-MM-DD' guardado es un día de calendario y no se convierte;
// un instante (Date) sí se lleva a la hora de Colombia. Lo que no es fecha se devuelve tal cual.
export function formatDate(value) {
  if (!value) return ''
  const key = value instanceof Date ? dateKey(value) : String(value)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : key
}

// Suma años a un 'YYYY-MM-DD'. Es aritmética de calendario (entra y sale en UTC): no usa zona. null si no es fecha.
export function addYears(key, years) {
  const d = new Date(key)
  if (Number.isNaN(d.getTime())) return null
  d.setUTCFullYear(d.getUTCFullYear() + years)
  return d.toISOString().split('T')[0]
}
