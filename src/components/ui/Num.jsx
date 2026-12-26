// Cifras siempre en Archivo con numerales tabulares. Con texto, envuelve cada número;
// con cualquier otro contenido (ya numérico) lo muestra completo en Archivo.
const RE = /(\d+(?:[.,:/]\d+)*)/g

export function Num({ children, className = '' }) {
  if (typeof children !== 'string') return <span className={`num ${className}`}>{children}</span>
  return children.split(RE).map((part, i) => (i % 2 ? <span key={i} className={`num text-[1.1em] ${className}`}>{part}</span> : part))
}
