# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Migración airports → organizations

Script: `scripts/migrate-airports-to-orgs.mjs` (usa `firebase-admin`; no borra nunca datos de origen ni sobrescribe destinos existentes).

> **La clave de la cuenta de servicio va FUERA del repositorio** (por ejemplo en una carpeta personal fuera del proyecto) y se pasa solo por variable de entorno. Nunca la copies dentro del repo; `.gitignore` bloquea `*serviceAccount*.json`, `*-sa.json` y `secrets/` como red de seguridad.

```bash
# Credenciales por variable de entorno (JSON o ruta al .json de la service account)
export FIREBASE_SERVICE_ACCOUNT=/ruta/service-account.json

node scripts/migrate-airports-to-orgs.mjs                 # dry-run (por defecto): solo imprime conteos y valores sembrados
node scripts/migrate-airports-to-orgs.mjs --only=EYP      # limitar a un aeropuerto
node scripts/migrate-airports-to-orgs.mjs --apply         # escribe
```

Por cada `airports/{code}`: crea `organizations/{code}` (sector Aeropuerto, formCode/formVersion/formApprovalDate del formato anterior), `sites/principal` con las zonas de aeropuerto, y copia `extinguishers` y `reports` (+ `siteId='principal'`) y `drafts`. En `users` agrega `orgId = airportCode` (no borra `airportCode`; no toca superadmin).
