// Utilidades mínimas para probar componentes en jsdom (sin dependencias extra).
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { clearLive } from '../lib/liveQuery'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let mounted = []

export async function mount(node) {
  const el = document.body.appendChild(document.createElement('div'))
  const root = createRoot(el)
  mounted.push({ el, root })
  await act(async () => root.render(node))
  return el
}
export function unmountAll() {
  mounted.forEach(({ el, root }) => { act(() => root.unmount()); el.remove() })
  mounted = []
}
export function cleanup() {
  unmountAll()
  clearLive() // las lecturas compartidas no pasan de una prueba a otra
}
export async function type(input, value) {
  const proto = Object.getPrototypeOf(input)
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value)
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  })
}
export const click = (el) => act(async () => el.click())
export const button = (el, text) => [...el.querySelectorAll('button')].find(b => b.textContent.includes(text))
