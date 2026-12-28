import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'
import { hideNav, mainItems } from './navItems'

// Navegación inferior entre las pantallas principales (usa solo rutas que ya existen).
export function BottomNav() {
  const { pathname } = useLocation()
  const { orgId } = useAuth()
  if (hideNav(pathname)) return null
  const items = mainItems(orgId)
  return (
    <nav aria-label="Principal"
      className="fixed bottom-0 inset-x-0 app-width z-20 grid lg:hidden bg-surface border-t border-card pb-[env(safe-area-inset-bottom)]"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(({ to, label, icon, end }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[13px] ${isActive ? 'text-ink font-medium' : 'text-ink-3'}`}>
          {({ isActive }) => (
            <>
              {isActive && <span aria-hidden="true" className="absolute -top-px inset-x-[30%] h-0.5 bg-ink" />}
              <Icon name={icon} size={22} />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
