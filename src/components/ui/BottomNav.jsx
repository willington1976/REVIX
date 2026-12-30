import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'
import { mainItems } from './navItems'

// Navegación inferior de las pantallas principales. La monta App, no cada pantalla:
// así no se desmonta al cambiar de pestaña y el indicador se desliza.
export function BottomNav() {
  const { pathname } = useLocation()
  const { user, orgId } = useAuth()
  const items = mainItems(orgId)
  const active = items.findIndex(({ to }) => to === pathname.replace(/(.)\/$/, '$1'))
  if (!user || active < 0) return null
  return (
    <nav aria-label="Principal"
      className="fixed bottom-0 inset-x-0 app-width z-20 grid lg:hidden bg-surface border-t border-card pb-[env(safe-area-inset-bottom)]"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      <span aria-hidden="true" data-indicator className="absolute left-0 -top-px h-0.5 flex justify-center transition-transform duration-(--dur-base) ease-out"
        style={{ width: `${100 / items.length}%`, transform: `translateX(${active * 100}%)` }}>
        <span className="w-2/5 h-full bg-ink" />
      </span>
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
