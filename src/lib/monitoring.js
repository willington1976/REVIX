// Monitoreo de errores con Sentry. Activo solo si existe VITE_SENTRY_DSN (ver docs/SEGURIDAD.md).
// Regla: nada de datos personales. No se asigna usuario, no se guardan migas (arrastran textos de la
// pantalla y URLs) y todo texto pasa por scrubEvent antes de salir.
import * as Sentry from '@sentry/react'

const clean = (s) => s
  .replace(/data:[a-z/+.-]+;base64,[a-z0-9+/=]+/gi, '[imagen]')
  .replace(/[\w.+-]+(@|%40)[\w-]+(\.[\w-]+)+/gi, '[correo]')
  .replace(/((?:https?|blob):[^\s"'?#]+)[?#][^\s"']*/g, '$1') // las URLs de Storage traen el token en la query

// Claves que pueden llevar texto de la pantalla o datos sueltos
const DROP = /^(extra|user|lcp\.element|lcp\.url|cls\.source.*|ui\.component_name)$/

const scrub = (v) => {
  if (typeof v === 'string') return clean(v)
  if (Array.isArray(v)) return v.map(scrub)
  if (!v || typeof v !== 'object') return v
  return Object.fromEntries(Object.entries(v).filter(([k]) => !DROP.test(k)).map(([k, x]) => [k, scrub(x)]))
}

// sdkProcessingMetadata es interno del SDK (tiene referencias circulares y no se envía)
export const scrubEvent = ({ sdkProcessingMetadata, ...event }) => ({ ...scrub(event), sdkProcessingMetadata })

export function initMonitoring() {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return
  const host = window.location.hostname
  Sentry.init({
    dsn,
    environment: host === 'localhost' ? 'local' : host.startsWith('revix-pruebas') ? 'pruebas' : 'produccion',
    sendDefaultPii: false,
    tracesSampleRate: 0.05,
    integrations: [Sentry.browserTracingIntegration({ enableInp: false })],
    beforeBreadcrumb: () => null,
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubEvent,
  })
}

// Sin init, captureException no hace nada.
export const reportError = (error, componentStack) =>
  Sentry.captureException(error, { contexts: { react: { componentStack } } })
