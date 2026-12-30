import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'
import { hideNav, mainItems } from './navItems'

// Última pestaña marcada: cada pantalla monta su barra y el indicador parte desde ahí.
let lastTab = -1

// Navegación inferior entre las pantallas principales (usa solo rutas que ya existen).
export function BottomNav() {
  const { pathname } = useLocation()
  const { orgId } = useAuth()
  const items = mainItems(orgId)
  const active = items.findIndex(({ to, end }) => pathname === to || (!end && pathname.startsWith(`${to}/`)))
  useEffect(() => { if (active >= 0) lastTab = active }, [active])
  if (hideNav(pathname)) return null
  return (
    <nav aria-label="Principal"
      className="fixed bottom-0 inset-x-0 app-width z-20 grid lg:hidden bg-surface border-t border-card pb-[env(safe-area-inset-bottom)]"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {active >= 0 && (
        <span key={active} aria-hidden="true" className={`absolute -top-px h-0.5 flex justify-center ${lastTab >= 0 && lastTab !== active ? 'tab-slide' : ''}`}
          style={{ width: `${100 / items.length}%`, left: `${(active * 100) / items.length}%`, '--from': `${(lastTab - active) * 100}%` }}>
          <span className="w-2/5 h-full bg-ink" />
        </span>
      )}
      {items.map(({ to, label, icon, end }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[13px] ${isActive ? 'text-ink font-medium' : 'text-ink-3'}`}>
          <Icon name={icon} size={22} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
