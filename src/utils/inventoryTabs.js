// ÚNICA definición de los estados de las pestañas del Inventario (la usan también las tarjetas de Hoy).
import { worstStatus } from './expiry.js'

const TAB_LEVELS = { ok: ['ok', 'none'], warning: ['critico', 'advertencia'], expired: ['vencido'] }

export const inTab = (ext, tab, now) => tab === 'all' || TAB_LEVELS[tab].includes(worstStatus(ext, now).level)
