import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { onSnapshot } from 'firebase/firestore'
import { auth } from '../firebase'
import { userDoc, orgDoc, sitesCol } from '../lib/paths'
import Splash from '../pages/Splash'
import ErrorScreen from '../components/ErrorScreen'
import { startPhotoSync } from '../lib/photoSync'
import { formatSource } from '../lib/templates'
import { clearLive, useLive } from '../lib/liveQuery'
import { loadOrgBranding } from '../utils/branding'
const AuthContext = createContext()
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState(null)
  const [attempt, setAttempt] = useState(0) // "Reintentar" vuelve a suscribirse y recarga el perfil
  // Modo soporte (solo superadmin): vive en memoria, nunca en Firestore.
  const [supportOrgId, setSupportOrgId] = useState(null)
  useEffect(() => {
    let uid, timer, stopProfile
    const stop = () => { stopProfile?.(); clearTimeout(timer) }
    const unsub = onAuthStateChanged(auth, (fu) => {
      stop()
      if (fu?.uid !== uid) {
        clearLive() // las lecturas compartidas son de la sesión anterior
        setProfile(null); setLoading(true)
      }
      uid = fu?.uid
      setProfileError(null)
      if (!fu) { setUser(null); setSupportOrgId(null); setLoading(false); return }
      let ready = false
      const fail = (err) => {
        console.error('Error cargando el perfil:', err)
        if (ready) return // ya hay perfil en pantalla
        clearTimeout(timer); setProfileError(err); setLoading(false)
      }
      timer = setTimeout(() => fail(new Error('No se pudo cargar tu perfil a tiempo')), 15000)
      // Primero el perfil en caché y después el del servidor. Los permisos los deciden las reglas.
      stopProfile = onSnapshot(userDoc(fu.uid), { includeMetadataChanges: true }, (s) => {
        // "No existe" desde la caché no dice nada: se espera al servidor.
        if (!s.exists() && s.metadata.fromCache) {
          if (navigator.onLine === false) fail(new Error('Sin conexión y sin perfil en este dispositivo'))
          return
        }
        ready = true; clearTimeout(timer)
        setUser(fu); setProfile(s.exists() ? s.data() : {}); setProfileError(null); setLoading(false)
      }, fail)
    })
    return () => { unsub(); stop() }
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

  // Organización y sedes activas: caché al instante, servidor cuando responda. Los cambios llegan solos.
  const orgLive = useLive(orgId && `org:${orgId}`, () => orgDoc(orgId))
  const sitesLive = useLive(orgId && `sites:${orgId}`, () => sitesCol(orgId))
  const org = orgLive.docs[0] ?? null
  const sites = useMemo(() => sitesLive.docs.filter(x => x.active !== false)
    .sort((a, b) => (a.name || '').localeCompare(b.name || '')), [sitesLive.docs])
  const sitesLoading = !!orgId && sitesLive.loading
  const orgStale = orgLive.stale
  // Plantilla y logo oficiales quedan en el dispositivo para emitir sin conexión.
  useEffect(() => {
    if (org) formatSource(org).then(loadOrgBranding).catch(() => {})
  }, [org?.id, org?.templateId, org?.logoUrl]) // eslint-disable-line react-hooks/exhaustive-deps
  const refreshOrg = () => {} // la suscripción ya entrega los cambios
  const orgName = org?.name ?? profile?.airportName ?? ''   // nunca el id interno en pantalla

  const login = (e,p) => signInWithEmailAndPassword(auth,e,p)
  const logout = () => { setSupportOrgId(null); return signOut(auth) }
  return <AuthContext.Provider value={{user,profile,orgId,org,orgName,orgStale,sites,sitesLoading,refreshOrg,isSuperAdmin,isSupport,readOnly,supportOrgId,setSupportOrgId,loading,login,logout}}>{loading ? <Splash/> : profileError
    ? <ErrorScreen title="No se pudo cargar tu perfil" message="Revisa tu conexión e inténtalo de nuevo." actionLabel="Reintentar"
        onAction={()=>{ setLoading(true); setAttempt(a=>a+1) }}/>
    : children}</AuthContext.Provider>
}
