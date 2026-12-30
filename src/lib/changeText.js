// Texto de un registro de cambio, con los labels del catálogo. Nunca muestra ids.
import { agentLabel, homologationLabel, parseHydro, unitLabel } from '../utils/catalog'
import { formatDate } from '../utils/dates'
import { plural } from '../utils/plural'

const hydro = (v) => {
  const n = parseHydro(v)
  return n === 'no_aplica' ? 'No aplica' : n ? `${n} ${plural(n, 'año', 'años')}` : String(v)
}
const FIELDS = {
  serial: ['Serial'], placa: ['Placa'], siteId: ['Sede'], zone: ['Zona'], exactLocation: ['Ubicación exacta'],
  type: ['Tipo', agentLabel], capacity: ['Capacidad'], capacityUnit: ['Unidad', unitLabel],
  expiryDate: ['Próxima recarga (vence)', formatDate], lastRecharge: ['Última recarga', formatDate],
  lastHydroTest: ['Último test hidrostático', formatDate], hydroIntervalYears: ['Intervalo hidrostático', hydro],
  homolograma: ['Homologación', homologationLabel], photoContext: ['Foto de entorno'], photoClose: ['Foto del extintor'],
}
const TITLES = { create: 'Extintor registrado', update: 'Datos editados', delete: 'Extintor eliminado', restore: 'Extintor restaurado' }

export const changeTitle = (change) => TITLES[change.action] ?? 'Cambio'

// Líneas "Campo: antes → después" (solo en ediciones).
export function changeLines(change, sites = []) {
  if (change.action !== 'update') return []
  const site = (id) => sites.find(s => s.id === id)?.name ?? 'Otra sede'
  return Object.entries(FIELDS).flatMap(([key, [label, format = String]]) => {
    const c = change.changes?.[key]
    if (!c) return []
    if (key.startsWith('photo')) return [`${label}: actualizada`]
    const show = (v) => (v === null || v === undefined || v === '' ? '—' : key === 'siteId' ? site(v) : format(v))
    const from = show(c.from), to = show(c.to)
    return from === to ? [] : [`${label}: ${from} → ${to}`]
  })
}
