import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary'
import { registerSW } from 'virtual:pwa-register'
import { setUpdateAvailable } from './lib/pwaUpdate'
import { initMonitoring } from './lib/monitoring'

initMonitoring() // antes de todo, para capturar también los errores de arranque

// Versión nueva: no se recarga sola. Se avisa (UpdatePrompt) y el usuario decide.
const updateSW = registerSW({ onNeedRefresh: () => setUpdateAvailable(() => updateSW(true)) })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
)
