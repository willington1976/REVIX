import { useNavigate, useLocation } from 'react-router-dom'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { useDesktop } from '../hooks/useDesktop'
import { useAuth } from '../contexts/AuthContext'
import { Icon, SupportBanner as SupportBannerView } from './ui'

export const SUPPORT_BAR_H = 48

// deskTitle: título corto de escritorio, cuando difiere del de celular.
export function TopBar({ title, deskTitle, back, right }) {
  const navigate = useNavigate()
  const desktop = useDesktop()
  return (
    <div className="sticky z-10 bg-surface lg:bg-page border-b border-line flex items-center min-h-14 pl-1 pr-3 gap-1 lg:gap-3"
         style={{ top: 'var(--support-offset, 0px)' }}>
      {back && (
        <button onClick={() => navigate(-1)} aria-label="Volver"
          className="size-14 shrink-0 flex items-center justify-center text-ink">
          <Icon name="left" />
        </button>
      )}
      <span className={`flex-1 min-w-0 font-title text-[18px] leading-tight ${back ? '' : 'pl-3'} lg:shrink-0 page-title`}>{(desktop && deskTitle) || title}</span>
      {right}
    </div>
  )
}

export function AppFooter() {
  const online = useOnlineStatus()
  if (online) return null   // "En línea" no se muestra: solo se avisa cuando falta la conexión
  return (
    <div className="fixed bottom-0 inset-x-0 app-width z-10 bg-surface border-t border-card px-4 min-h-10 flex items-center gap-2 text-[14px] font-medium" role="status">
      <span aria-hidden="true" className="size-2 rounded-xs bg-red" />
      Sin conexión
    </div>
  )
}

// Banda fija visible en modo soporte (superadmin viendo una organización).
export function SupportBanner() {
  const { isSupport, orgName, setSupportOrgId } = useAuth()
  const { pathname } = useLocation()
  if (!isSupport) return null
  // Importar es la única escritura permitida en soporte: el aviso lo dice en esa pantalla.
  const text = pathname === '/extinguishers/import' ? 'Modo soporte — solo lectura, excepto importar inventario' : undefined
  return <SupportBannerView text={text} orgName={orgName} onExit={() => setSupportOrgId(null)} height={SUPPORT_BAR_H} />
}
