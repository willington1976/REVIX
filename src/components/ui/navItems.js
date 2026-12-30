// Destinos de navegación. Los comparten la barra inferior, el menú lateral y Cuenta.
const ITEMS = [
  { to: '/', label: 'Hoy', icon: 'today', end: true },
  { to: '/extinguishers', label: 'Inventario', icon: 'ext', needsOrg: true },
  { to: '/reports', label: 'Informes', icon: 'file', needsOrg: true },
  { to: '/account', label: 'Cuenta', icon: 'user' },
]
// Mismas reglas que las rutas de App.jsx (roles, needsOrg): cada destino solo aparece si el rol puede entrar.
// Si una ruta suma `roles`, agrégalo aquí también.
export const mainItems = (orgId) => ITEMS.filter(it => !it.needsOrg || orgId)

export function adminItems(role, readOnly) {
  if (!['admin', 'superadmin'].includes(role)) return []
  return [
    // En modo soporte /users redirige a Hoy: no se ofrece.
    ...(readOnly ? [] : [{ to: '/users', label: 'Usuarios', sub: 'Gestión de acceso', icon: 'users' }]),
    role === 'admin'
      ? { to: '/sites', label: 'Organización y sedes', sub: 'Datos, logo, sedes y zonas', icon: 'building' }
      : readOnly // en modo soporte, entrar a la lista sale del modo (Organizations.jsx)
        ? { to: '/organizations', label: 'Volver a Organizaciones', sub: 'Salir del modo soporte', icon: 'left' }
        : { to: '/organizations', label: 'Organizaciones', sub: 'Crear y gestionar clientes', icon: 'users' },
  ]
}

// La barra y el menú se ocultan durante todo el flujo de inspección (escáner, checklist y resumen viven en /inspect).
export const hideNav = (pathname) => pathname === '/inspect' || pathname.startsWith('/inspect/')
