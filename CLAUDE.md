# REVIX — notas para Claude

PWA de inspección de extintores (React 19 + Vite + Firebase + Vercel). Multiempresa: `superadmin` / `admin` / `inspector` por `orgId`.

## Auditoría externa
Existe una auditoría de producción en [`AUDITORIA.md`](AUDITORIA.md) (2026-12-25), con la columna "Estado tras corrección".
Estado actual (rama `sena-ui`): corregidas en el repo la inspección en curso (IndexedDB), el aviso de actualización, el borrador por usuario, los informes íntegros, los usuarios por Cloud Functions, errores visibles, estado offline honesto, rutas antiguas cerradas, dependencias, CI y cabeceras. **Siguen pendientes (consola, no código):** respaldos/PITR, monitoreo externo, desactivar el registro público de Auth, y que producción despliegue desde la rama correcta.
Las pruebas de ataque a las reglas están en `tests/rules/auditoria-ataques.test.js` (se ejecutan con `npm run test:rules`).

## Orden de despliegue (obligatorio)
1. `firebase deploy --only functions` (las funciones nuevas son aditivas; el `main` actual no las usa).
2. Probar en el preview de `sena-ui`: crear usuario, desactivar y eliminar.
3. Merge de `sena-ui` a `main` (despliegue de Vercel).
4. **Solo entonces** `firebase deploy --only firestore:rules,storage`.
5. Al final, desactivar el registro público de Auth (Console → Authentication → Settings → User actions). Antes no: el `main` actual crea usuarios con ese registro y se rompería.

## Comandos
`npm run build` · `npm run lint` · `npm test` (unitarias) · `npm run test:rules` (emuladores, requiere Java 21) · `npm run dev:emu`.

## ⚠ Reglas de Firestore/Storage: orden de despliegue
Las reglas de `sena-ui` **cierran** `airports/` y las rutas antiguas de Storage (`inspections/**`, `extinguishers/**`), obligan `inspectorUid` en los informes y prohíben crear/eliminar usuarios desde el navegador. El `main` actual **todavía usa** esas rutas y crea usuarios desde el cliente.
**Despliega las reglas (`firebase deploy --only firestore:rules,storage`) SOLO después del merge a `main`** y de desplegar las functions; antes, rompen la producción actual.
