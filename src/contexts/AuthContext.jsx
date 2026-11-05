import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { getDoc, getDocs } from 'firebase/firestore'
import { auth } from '../firebase'
import { userDoc, orgDoc, sitesCol } from '../lib/paths'
import Splash from '../pages/Splash'
const AuthContext = createContext()
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [org, setOrg] = useState(null)
  const [sites, setSites] = useState([])
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fu) => {
      if (fu) { const s = await getDoc(userDoc(fu.uid)); setUser(fu); setProfile(s.exists()?s.data():{}) }
      else { setUser(null); setProfile(null) }
      setLoading(false)
    })
    return unsub
  }, [])
  // orgId efectivo. TRANSICIÓN: mientras no se ejecute la migración, los usuarios
  // viejos solo tienen airportCode (que equivale al orgId migrado).
  const orgId = profile?.orgId ?? profile?.airportCode ?? null

  // Datos de la organización y sus sedes activas
  useEffect(() => {
    let alive = true
    if (!orgId) { setOrg(null); setSites([]); return }
    Promise.all([getDoc(orgDoc(orgId)), getDocs(sitesCol(orgId))])
      .then(([o, s]) => {
        if (!alive) return
        setOrg(o.exists() ? { id: o.id, ...o.data() } : null)
        setSites(s.docs.map(d => ({ id: d.id, ...d.data() }))
          .filter(x => x.active !== false)
          .sort((a, b) => (a.name || '').localeCompare(b.name || '')))
      })
      .catch(err => { console.error('Error cargando organización:', err); if (alive) { setOrg(null); setSites([]) } })
    return () => { alive = false }
  }, [orgId])
  const orgName = org?.name ?? profile?.airportName ?? orgId

  const login = (e,p) => signInWithEmailAndPassword(auth,e,p)
  const logout = () => signOut(auth)
  return <AuthContext.Provider value={{user,profile,orgId,org,orgName,sites,loading,login,logout}}>{!loading&&children}</AuthContext.Provider>
}
