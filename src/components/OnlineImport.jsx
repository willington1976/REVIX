// La pantalla de importar y exceljs no van en el precache (ver vite.config.js): solo se piden con conexión.
// Este envoltorio sí va en el paquete principal, para poder avisarlo.
import { lazy, useState } from 'react'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { TopBar, AppFooter } from './AppShell'

function Unavailable() {
  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Importar inventario" back />
      <p role="status" className="alert-warn mx-4 my-5 px-3.5 py-2.5 text-[15px]">Importar requiere conexión a internet</p>
      <AppFooter />
    </div>
  )
}

const ImportInventory = lazy(() => import('../pages/ImportInventory').catch(() => ({ default: Unavailable })))

export default function OnlineImport() {
  const online = useOnlineStatus()
  const [opened, setOpened] = useState(online) // una vez abierta, perder la señal no borra la vista previa
  if (online && !opened) setOpened(true)
  return opened ? <ImportInventory /> : <Unavailable />
}
