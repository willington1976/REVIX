// El compilador de reglas no debe dar avisos (funciones sin usar, etc.).
// Solo Firestore: el emulador de Storage no expone esta revisión.
import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { PROJECT_ID } from './setup'

it('firestore.rules compila sin avisos', async () => {
  const res = await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT_ID}:securityRules`, {
    method: 'PUT',
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: readFileSync('firestore.rules', 'utf8') }] } }),
  })
  expect(res.status).toBe(200)
  expect((await res.json()).issues ?? []).toEqual([])
})
