#!/usr/bin/env node
// Levanta los emuladores (Auth, Firestore, Storage, Functions y UI) con persistencia en ./.emu-data.
// - sincroniza functions/shared (la función lo necesita para cargar)
// - importa .emu-data solo si ya existe (la primera vez no hay nada que importar)
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { syncShared } from './sync-functions-shared.mjs'
import { EMU_PROJECT } from './emu-env.mjs'

syncShared()
const args = ['emulators:start', '--project', EMU_PROJECT, '--export-on-exit=./.emu-data']
if (existsSync('.emu-data/firebase-export-metadata.json')) args.push('--import=./.emu-data')

const child = spawn('firebase', args, { stdio: 'inherit', shell: true })
child.on('exit', code => process.exit(code ?? 0))
