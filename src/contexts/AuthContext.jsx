import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getDoc, getDocs } from 'firebase/firestore'
import { auth } from '../firebase'
import { userDoc, orgDoc, sitesCol } from '../lib/paths'
import Splash from '../pages/Splash'
import ErrorScreen from '../components/ErrorScreen'
import { withTimeout } from '../lib/withTimeout'
import { startPhotoSync } from '../lib/photoSync'
import { formatSource } from '../lib/templates'
import { clearLive } from '../lib/liveQuery'
import { loadOrgBranding } from '../utils/branding'
const AuthContext = createContext()
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState(null)
  const [attempt, setAttempt] = useState(0) // "Reintentar" vuelve a suscribirse y recarga el perfil
  const [org, setOrg] = useState(null)
  const [sites, setSites] = useState([])
  const [orgVersion, setOrgVersion] = useState(0) // fuerza recarga tras editar la organización/sedes
  // Modo soporte (solo superadmin): vive en memoria, nunca en Firestore.
  const [supportOrgId, setSupportOrgId] = useState(null)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fu) => {
      clearLive() // las lecturas compartidas son de la sesión anterior
      if (fu) {
        setProfileError(null)
        try {
          const s = await withTimeout(getDoc(userDoc(fu.uid)), 15000, 'No se pudo cargar tu perfil a tiempo')
          setUser(fu); setProfile(s.exists()?s.data():{})
        } catch (err) { console.error('Error cargando el perfil:', err); setProfileError(err) }
      }
      else { setUser(null); setProfile(null); setSupportOrgId(null); setProfileError(null) }
      setLoading(false)
    })
    return unsub
  }, [attempt])
  const isSuperAdmin = profile?.role === 'superadmin'
  // orgId efectivo. El superadmin no tiene org propia: usa la del modo soporte.
  // TRANSICIÓN: mientras no se ejecute la migración, los usuarios viejos solo
  // tienen airportCode (que equivale al orgId migrado).
  const orgId = isSuperAdmin ? supportOrgId : (profile?.orgId ?? profile?.airportCode ?? null)
  const isSupport = isSuperAdmin && !!supportOrgId
  const readOnly = isSupport   // en modo soporte no se escribe nada

  // Sube las fotos pendientes al abrir la app y cada vez que vuelve la conexión
  useEffect(() => startPhotoSync(user?.uid), [user?.uid])

  // Datos de la organización y sus sedes activas
  useEffect(() => {
    let alive = true
    if (!orgId) { setOrg(null); setSites([]); return }
    // Lecturas independientes: sin conexión, que falte una en la caché no puede tumbar la otra.
    getDoc(orgDoc(orgId))
      .then(o => {
        if (!alive) return
        const data = o.exists() ? { id: o.id, ...o.data() } : null
        setOrg(data)
        // Plantilla y logo oficiales quedan en el dispositivo para emitir sin conexión.
        if (data) formatSource(data).then(loadOrgBranding).catch(() => {})
      })
      .catch(err => { console.error('Error cargando organización:', err); if (alive) setOrg(null) })
    getDocs(sitesCol(orgId))
      .then(s => {
        if (!alive) return
        setSites(s.docs.map(d => ({ id: d.id, ...d.data() }))
          .filter(x => x.active !== false)
          .sort((a, b) => (a.name || '').localeCompare(b.name || '')))
      })
      .catch(err => { console.error('Error cargando sedes:', err); if (alive) setSites([]) })
    return () => { alive = false }
  }, [orgId, orgVersion])
  const refreshOrg = () => setOrgVersion(v => v + 1)
  const orgName = org?.name ?? profile?.airportName ?? ''   // nunca el id interno en pantalla

  const login = (e,p) => signInWithEmailAndPassword(auth,e,p)
  const logout = () => { setSupportOrgId(null); return signOut(auth) }
  return <AuthContext.Provider value={{user,profile,orgId,org,orgName,sites,refreshOrg,isSuperAdmin,isSupport,readOnly,supportOrgId,setSupportOrgId,loading,login,logout}}>{loading ? <Splash/> : profileError
    ? <ErrorScreen title="No se pudo cargar tu perfil" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar"
        onAction={()=>{ setLoading(true); setAttempt(a=>a+1) }}/>
    : children}</AuthContext.Provider>
}
