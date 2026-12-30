import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Splash from './Splash'

describe('indicador de carga', () => {
  it('muestra el ícono, sin texto, y los puntitos todavía no', () => {
    const html = renderToStaticMarkup(<Splash />)
    expect(html).toContain('src="/icon.svg"')
    expect(html).not.toContain('REVI')
    expect(html).not.toContain('animate-load-dot')
  })
  it('tiene rol de estado y etiqueta "Cargando"', () => {
    const html = renderToStaticMarkup(<Splash />)
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-label="Cargando"')
  })
})
