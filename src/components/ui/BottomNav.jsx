import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'

const ITEMS = [
  { to: '/', label: 'Hoy', icon: 'today', end: true },
  { to: '/extinguishers', label: 'Inventario', icon: 'ext', needsOrg: true },
  { to: '/reports', label: 'Informes', icon: 'file', needsOrg: true },
  { to: '/account', label: 'Cuenta', icon: 'user' },
]
// Mismas reglas que las rutas de App.jsx (roles, needsOrg): cada destino solo aparece si el rol puede entrar.
// Si una ruta suma `roles`, agrégalo aquí también.

// Oculta durante todo el flujo de inspección (escáner, checklist y resumen viven en /inspect).
const HIDDEN_ON = ['/inspect']

// Navegación inferior entre las pantallas principales (usa solo rutas que ya existen).
export function BottomNav() {
  const { pathname } = useLocation()
  const { profile, orgId } = useAuth()
  if (HIDDEN_ON.some(p => pathname === p || pathname.startsWith(p + '/'))) return null
  const items = ITEMS.filter(it => (!it.roles || it.roles.includes(profile?.role)) && (!it.needsOrg || orgId))
  return (
    <nav aria-label="Principal"
      className="fixed bottom-0 inset-x-0 z-20 grid bg-surface border-t border-line shadow-bar pb-[env(safe-area-inset-bottom)]"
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
