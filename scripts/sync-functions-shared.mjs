#!/usr/bin/env node
// Copia la lógica de vencimientos del frontend a functions/shared/ para que las Cloud Functions
// usen EXACTAMENTE el mismo código (una sola fuente de verdad: src/utils/expiry.js).
// Firebase solo empaqueta la carpeta functions/, por eso no se puede importar desde ../src en producción.
// Se ejecuta solo antes de desplegar (predeploy en firebase.json) y antes de las pruebas.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
export const SHARED_FILES = ['capacityRules.js', 'dates.js', 'expiry.js', 'extinguisherTypes.js', 'normalize.js']

export function syncShared() {
  const dest = join(root, 'functions', 'shared')
  mkdirSync(dest, { recursive: true })
  for (const f of SHARED_FILES) copyFileSync(join(root, 'src', 'utils', f), join(dest, f))
  return dest
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('functions/shared sincronizado desde src/utils:', syncShared())
}
