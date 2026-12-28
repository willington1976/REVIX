import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { SupportBanner, SUPPORT_BAR_H } from './components/AppShell'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ExtinguisherForm from './pages/ExtinguisherForm'
import ExtinguisherList from './pages/ExtinguisherList'
import InspectSession from './pages/InspectSession'
import Reports from './pages/Reports'
import UserManagement from './pages/UserManagement'
import ExtinguisherDetail from './pages/ExtinguisherDetail'
import MyAccount from './pages/MyAccount'
import NotFound from './pages/NotFound'
import Organizations from './pages/Organizations'
import Sites from './pages/Sites'
import SyncStatus from './components/SyncStatus'
import UpdatePrompt from './components/UpdatePrompt'
import { SideNav } from './components/ui/SideNav'

// roles: roles permitidos · needsOrg: requiere una organización activa (el superadmin
// solo la tiene en modo soporte) · writes: pantalla de escritura, bloqueada en modo soporte.
function PrivateRoute({ children, roles, needsOrg, writes }) {
  const { user, profile, orgId, readOnly } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(profile?.role)) return <Navigate to="/" replace />
  if (needsOrg && !orgId) return <Navigate to="/" replace />
  if (writes && readOnly) return <Navigate to="/" replace />
  return children
}

function AppRoutes() {
  const { user, isSupport } = useAuth()
  return (
    <div style={isSupport ? { '--support-offset': `${SUPPORT_BAR_H}px`, paddingTop: SUPPORT_BAR_H } : undefined}>
    <SupportBanner />
    <SideNav />
    {/* En escritorio el contenido llega a 1200px, centrado junto al menú, con 32px de margen. */}
    <div className="lg:max-w-[1232px] lg:mx-auto lg:px-4">
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
      <Route path="/extinguishers" element={<PrivateRoute needsOrg><ExtinguisherList /></PrivateRoute>} />
      <Route path="/extinguishers/new" element={<PrivateRoute roles={['admin','superadmin']} needsOrg writes><ExtinguisherForm /></PrivateRoute>} />
      <Route path="/extinguishers/:id" element={<PrivateRoute roles={['admin','superadmin']} needsOrg><ExtinguisherDetail /></PrivateRoute>} />
      <Route path="/inspect" element={<PrivateRoute needsOrg writes><InspectSession /></PrivateRoute>} />
      <Route path="/reports" element={<PrivateRoute needsOrg><Reports /></PrivateRoute>} />
      <Route path="/users" element={<PrivateRoute roles={['admin','superadmin']} writes><UserManagement /></PrivateRoute>} />
      <Route path="/sites" element={<PrivateRoute roles={['admin']} needsOrg writes><Sites /></PrivateRoute>} />
      <Route path="/organizations" element={<PrivateRoute roles={['superadmin']}><Organizations /></PrivateRoute>} />
      <Route path="/account" element={<PrivateRoute><MyAccount /></PrivateRoute>} />
      <Route path="*" element={<NotFound/>} />
    </Routes>
    </div>
    <SyncStatus />
    <UpdatePrompt />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
