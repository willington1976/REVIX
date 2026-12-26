import { Component } from 'react'
import ErrorScreen from './ErrorScreen'
import { reportError } from '../lib/monitoring'

// Captura errores de render en cualquier parte de la app: nunca más pantalla en blanco.
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) {
    console.error('Error de interfaz:', error, info?.componentStack)
    reportError(error, info?.componentStack)
  }
  render() {
    if (!this.state.error) return this.props.children
    return <ErrorScreen title="La aplicación tuvo un problema" message="Tu inspección en curso sigue guardada en este dispositivo. Recarga para continuar." />
  }
}
