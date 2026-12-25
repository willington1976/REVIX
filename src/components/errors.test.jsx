import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ErrorScreen from './ErrorScreen'
import ErrorBoundary from './ErrorBoundary'
import { LoadingView, LOAD_TIMEOUT_MS } from './LoadingNote'

describe('pantallas de error', () => {
  it('ErrorScreen muestra el mensaje y el botón Recargar', () => {
    const html = renderToStaticMarkup(<ErrorScreen message="algo falló" />)
    expect(html).toContain('algo falló')
    expect(html).toContain('Recargar')
  })
  it('ErrorScreen con perfil fallido ofrece Reintentar', () => {
    expect(renderToStaticMarkup(<ErrorScreen title="No se pudo cargar tu perfil" actionLabel="Reintentar" />)).toContain('Reintentar')
  })
  it('ErrorBoundary pasa a la pantalla de error al fallar un hijo', () => {
    expect(ErrorBoundary.getDerivedStateFromError(new Error('x'))).toHaveProperty('error')
    const b = new ErrorBoundary({ children: 'hijo' })
    b.state = { error: new Error('x') }
    expect(renderToStaticMarkup(b.render())).toContain('Recargar')
    b.state = { error: null }
    expect(b.render()).toBe('hijo')
  })
})

describe('spinners con tiempo límite', () => {
  it('el límite es de 15 s', () => expect(LOAD_TIMEOUT_MS).toBe(15000))
  it('mientras carga muestra el texto; vencido el tiempo, mensaje y Reintentar', () => {
    expect(renderToStaticMarkup(<LoadingView label="Cargando informes..." timedOut={false} />)).toContain('Cargando informes...')
    const late = renderToStaticMarkup(<LoadingView label="Cargando informes..." timedOut onRetry={() => {}} />)
    expect(late).toContain('Reintentar')
    expect(late).toContain('tardando')
  })
})
