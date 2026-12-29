import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import Splash from './Splash'

describe('indicador de carga', () => {
  it('tiene rol de estado y etiqueta "Cargando"', () => {
    const html = renderToStaticMarkup(<Splash />)
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-label="Cargando"')
  })
})
