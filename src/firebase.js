import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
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
export const auth = getAuth(app)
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
