import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Icon } from './Icon'
import { adminItems, hideNav, mainItems } from './navItems'
import { ROLE_CFG } from '../../utils/roles'
import LogoutSheet from '../LogoutSheet'

// Menú lateral de escritorio (desde 1024px); por debajo se usa la BottomNav.
// Su presencia (data-side-nav) activa la distribución de escritorio en tokens.css.
export function SideNav() {
  const { pathname } = useLocation()
  const { user, profile, orgId, org, orgName, isSuperAdmin, readOnly, logout } = useAuth()
  const [leaving, setLeaving] = useState(false)
  const nav = useRef(null)
  const [mark, setMark] = useState(null) // resaltado de la pestaña activa: se desliza hasta ella
  useLayoutEffect(() => {
    const el = nav.current?.querySelector('a[aria-current="page"]')
    const next = el ? { top: el.offsetTop, height: el.offsetHeight } : null
    if (next?.top !== mark?.top || next?.height !== mark?.height) setMark(next)
  })
  if (!user || hideNav(pathname)) return null
  const admin = adminItems(profile?.role, readOnly)
  const name = profile?.name?.trim().split(/\s+/)[0] || ''
  const link = ({ to, label, icon, end }) => (
    <NavLink key={to} to={to} end={end}
      className={({ isActive }) => `relative flex items-center gap-3 shrink-0 min-h-12 px-3 rounded-md text-[15px] ${isActive ? 'text-ink font-medium' : 'text-ink-2'}`}>
      <Icon name={icon} size={20} />
      {label}
    </NavLink>
  )
  return (
    <>
    <nav ref={nav} data-side-nav aria-label="Lateral"
      className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[240px] z-20 flex-col overflow-y-auto bg-surface border-r border-card">
      {mark && <span aria-hidden="true" className="absolute inset-x-2 top-0 rounded-md bg-line transition-[transform,height] duration-(--dur-base) ease-out"
        style={{ height: mark.height, transform: `translateY(${mark.top}px)` }} />}
      <div className="px-4 min-h-14 py-3 shrink-0 flex flex-col justify-center border-b border-line">
        <p className="font-title text-[17px] leading-tight break-words">{isSuperAdmin && !orgId ? 'Plataforma' : orgName}</p>
        {orgId && org?.icaoCode && <p className="text-[13px] text-ink-2">{org.icaoCode}</p>}
      </div>
      <div className="p-2 flex flex-col gap-1">{mainItems(orgId).map(link)}</div>
      {admin.length > 0 && (
        <div className="p-2 flex flex-col gap-1 border-t border-line">{admin.map(link)}</div>
      )}
      <div className="mt-auto sticky bottom-0 shrink-0 bg-surface border-t border-line pl-4 pr-2 py-2 flex items-center gap-2.5">
        <span aria-hidden="true" className="size-9 shrink-0 rounded-full bg-line flex items-center justify-center font-title">{name.charAt(0).toUpperCase() || '?'}</span>
        <span className="flex-1 min-w-0 leading-tight">
          <span className="block font-medium truncate">{name}</span>
          <span className="block text-[13px] text-ink-2">{ROLE_CFG[profile?.role]?.label}</span>
        </span>
        <button type="button" onClick={() => setLeaving(true)} aria-label="Cerrar sesión" title="Cerrar sesión"
          className="size-11 shrink-0 flex items-center justify-center rounded-md text-ink-2 pressable">
          <Icon name="logout" size={20} />
        </button>
      </div>
    </nav>
    {leaving && <LogoutSheet onCancel={() => setLeaving(false)} onConfirm={() => { setLeaving(false); logout() }} />}
    </>
  )
}
