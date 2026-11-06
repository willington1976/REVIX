// Utilidades comunes de los scripts que hablan con los emuladores (nunca con producción).
export const EMU_PROJECT = 'demo-revix'
export const EMU_HOSTS = {
  firestore: '127.0.0.1:8080',
  auth: '127.0.0.1:9099',
  storage: '127.0.0.1:9199',
}

// Aborta si no hay emulador de Firestore configurado: así ningún script de pruebas toca producción por error.
export function requireEmulator(scriptName) {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    console.error(`\n✗ ${scriptName}: FIRESTORE_EMULATOR_HOST no está definido.\n` +
      '  Este script SOLO funciona contra el emulador. Ejecútalo con `npm run emu:...` (con `npm run emu` corriendo).')
    process.exit(1)
  }
  process.env.GCLOUD_PROJECT ||= EMU_PROJECT
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= EMU_HOSTS.auth
  return process.env.GCLOUD_PROJECT
}
