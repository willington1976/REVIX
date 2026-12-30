import { useEffect, useState } from 'react'

// Pantalla de carga: el mismo ícono y tamaño que el arranque de Android, para que no haya salto.
export default function Splash() {
  const [slow, setSlow] = useState(false) // los puntitos solo si la carga pasa de 500ms
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 500)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="bg-splash min-h-dvh flex items-center justify-center" role="status" aria-label="Cargando">
      <div className="relative">
        <img src="/icon.svg" alt="" width="128" height="128" className="size-32" />
        {slow && (
          <div className="absolute top-full inset-x-0 mt-6 flex justify-center gap-2.5" aria-hidden="true">
            {['bg-red-num', 'bg-yellow-num', 'bg-green-num'].map((color, i) => (
              <span key={color} className={`size-2.5 rounded-full ${color} animate-load-dot motion-reduce:opacity-70`} style={{ animationDelay: `${i * 0.16}s` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
