import { NavLink } from 'react-router-dom'
import { Icon } from './Icon'

const ITEMS = [
  { to: '/', label: 'Hoy', icon: 'today', end: true },
  { to: '/extinguishers', label: 'Inventario', icon: 'ext' },
  { to: '/reports', label: 'Informes', icon: 'file' },
  { to: '/account', label: 'Cuenta', icon: 'user' },
]

// Navegación inferior entre las pantallas principales (usa solo rutas que ya existen).
export function BottomNav() {
  return (
    <nav aria-label="Principal"
      className="fixed bottom-0 inset-x-0 z-20 grid grid-cols-4 bg-card border-t-2 border-ink pb-[env(safe-area-inset-bottom)]">
      {ITEMS.map(({ to, label, icon, end }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 min-h-[60px] text-[13px] ${isActive ? 'text-ink font-extrabold' : 'text-ink-2'}`}>
          {({ isActive }) => (
            <>
              {isActive && <span aria-hidden="true" className="absolute -top-0.5 inset-x-[22%] h-[5px] bg-ink" />}
              <Icon name={icon} />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
