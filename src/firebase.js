import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator,
} from 'firebase/auth'
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from 'firebase/firestore'
import { getStorage, connectStorageEmulator } from 'firebase/storage'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'

// Desarrollo local contra los emuladores (npm run dev:emu). Sin esta variable, nada cambia.
export const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === 'true'

export const firebaseConfig = USE_EMULATORS
  // Proyecto "demo-": nunca coincide con producción; las claves son de relleno.
  ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-revix',
      storageBucket: 'demo-revix.appspot.com', messagingSenderId: '0', appId: 'demo-app' }
  : {
      apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId:             import.meta.env.VITE_FIREBASE_APP_ID,
    }

const app = initializeApp(firebaseConfig)

// App Check: solo si hay clave de sitio; sin ella la app funciona igual. Va antes de los demás servicios.
const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY
if (siteKey) {
  // En desarrollo (local y emuladores) se usa un token de depuración en vez de reCAPTCHA. Vite elimina
  // este bloque del build, así que el token nunca llega a producción. Ver docs/SEGURIDAD.md.
  if (import.meta.env.DEV) self.FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true })
}
// initializeAuth sin popupRedirectResolver (solo hay correo y contraseña): así no se carga el iframe de
// Google y la CSP no necesita esos orígenes. Mismas persistencias que getAuth: las sesiones se conservan.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
})
// Caché persistente (IndexedDB): lecturas y escrituras funcionan sin conexión y se sincronizan solas.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
export const storage = getStorage(app)
export const functions = getFunctions(app, 'us-central1')

if (USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  console.info('[REVIX] Modo emuladores: Auth 9099 · Firestore 8080 · Storage 9199 · Functions 5001')
}
