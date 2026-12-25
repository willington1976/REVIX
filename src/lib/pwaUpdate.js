// Estado del aviso "Hay una versión nueva". Sin imports de PWA para poder probarlo.
let needRefresh = false
let applyUpdate = () => {}
const listeners = new Set()

export const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb) }
export const getNeedRefresh = () => needRefresh
export function setUpdateAvailable(apply) {
  needRefresh = true
  applyUpdate = apply
  listeners.forEach(cb => cb())
}
export const applyNow = () => applyUpdate()

// Durante la inspección nunca se interrumpe: el aviso espera a que el usuario salga del flujo.
export const shouldShowUpdate = (hasUpdate, pathname) => hasUpdate && !pathname.startsWith('/inspect')
