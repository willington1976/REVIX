import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'
import { adminItems, hideNav, mainItems } from './navItems'

// Menú lateral de escritorio (desde 1024px); por debajo se usa la BottomNav.
// Su presencia (data-side-nav) activa la distribución de escritorio en tokens.css.
export function SideNav() {
  const { pathname } = useLocation()
  const { user, profile, orgId, orgName, isSuperAdmin, readOnly } = useAuth()
  const nav = useRef(null)
  const [mark, setMark] = useState(null) // resaltado de la pestaña activa: se desliza hasta ella
  useLayoutEffect(() => {
    const el = nav.current?.querySelector('a[aria-current="page"]')
    const next = el ? { top: el.offsetTop, height: el.offsetHeight } : null
    if (next?.top !== mark?.top || next?.height !== mark?.height) setMark(next)
  })
  if (!user || hideNav(pathname)) return null
  const admin = adminItems(profile?.role, readOnly)
  const link = ({ to, label, icon, end }) => (
    <NavLink key={to} to={to} end={end}
      className={({ isActive }) => `relative flex items-center gap-3 shrink-0 min-h-12 px-3 rounded-md text-[15px] ${isActive ? 'text-ink font-medium' : 'text-ink-2'}`}>
      <Icon name={icon} size={20} />
      {label}
    </NavLink>
  )
  return (
    <nav ref={nav} data-side-nav aria-label="Lateral"
      className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[240px] z-20 flex-col overflow-y-auto bg-surface border-r border-card">
      {mark && <span aria-hidden="true" className="absolute inset-x-2 top-0 rounded-md bg-line transition-[transform,height] duration-(--dur-base) ease-out"
        style={{ height: mark.height, transform: `translateY(${mark.top}px)` }} />}
      <p className="px-4 min-h-14 py-3 shrink-0 flex items-center font-title text-[17px] leading-tight break-words border-b border-line">
        {isSuperAdmin && !orgId ? 'Plataforma' : orgName}
      </p>
      <div className="p-2 flex flex-col gap-1">{mainItems(orgId).map(link)}</div>
      {admin.length > 0 && (
        <div className="p-2 flex flex-col gap-1 border-t border-line">{admin.map(link)}</div>
      )}
    </nav>
  )
}
