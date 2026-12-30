// Movimiento y vibración compartidos. Con prefers-reduced-motion no se anima ni se vibra.
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export const OK_PULSE = 30
export const ERROR_PULSE = [20, 60, 20]

export const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Preferencia "Vibración" (Cuenta): por dispositivo y activada por defecto.
const VIBRATION_KEY = 'revix:vibracion'
export function vibrationEnabled() {
  try { return localStorage.getItem(VIBRATION_KEY) !== '0' } catch { return true }
}
export function setVibrationEnabled(on) {
  try { localStorage.setItem(VIBRATION_KEY, on ? '1' : '0') } catch { /* sin almacenamiento: no se recuerda */ }
}

// Chrome solo vibra si ya hubo un toque en la página (activación "sticky"): sirve también tras una respuesta asíncrona.
export function vibrate(pattern) {
  if (!vibrationEnabled() || reducedMotion() || globalThis.document?.visibilityState === 'hidden') return
  try { navigator.vibrate?.(pattern) } catch { /* el navegador puede negarlo */ }
}

// Primera vez en la sesión: verdadero hasta poco después de que el contenido esté listo.
const seen = new Set()
export function useFirstInSession(key, ready = true) {
  const [on, setOn] = useState(() => !seen.has(key))
  useEffect(() => {
    if (!ready || !on) return
    seen.add(key)
    const timer = setTimeout(() => setOn(false), 1000) // después, filtrar o volver no repite la animación
    return () => clearTimeout(timer)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps
  return on
}
// Entrada escalonada: las primeras 12 piezas, con 30ms entre una y otra (tokens.css).
export const enterProps = (on, i) => (on && i < 12 ? { 'data-enter': '', style: { '--i': i } } : {})

// Cierra una fila (se desvanece y su altura llega a 0, --dur-base) y después ejecuta remove().
export function closeRow(el, remove) {
  if (!el?.animate || reducedMotion()) return remove()
  el.style.overflow = 'hidden'
  const animation = el.animate(
    [{ height: `${el.offsetHeight}px`, opacity: 1 }, { height: 0, minHeight: 0, paddingBlock: 0, borderBlockWidth: 0, opacity: 0 }],
    { duration: 250, easing: 'cubic-bezier(0, 0, .2, 1)', fill: 'forwards' },
  )
  animation.finished.then(() => {
    flushSync(remove)
    animation.cancel() // React puede reutilizar el nodo (zonas con key por índice)
    el.style.overflow = ''
  })
}
