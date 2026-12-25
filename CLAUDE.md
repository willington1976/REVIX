# REVIX — notas para Claude

PWA de inspección de extintores (React 19 + Vite + Firebase + Vercel). Multiempresa: `superadmin` / `admin` / `inspector` por `orgId`.

## Auditoría externa
Existe una auditoría de producción en [`AUDITORIA.md`](AUDITORIA.md) (rama `auditoria/produccion`, 2026-12-25).
Veredicto: **no lista para usuarios reales**. Falla crítica: sin respaldos. Altas: inspección en curso solo en memoria, borrador único por organización, sin monitoreo, producción desplegada desde `main` (no `sena-ui`).
Antes de desplegar, lee las fallas ordenadas por gravedad y "Lo que debes probar tú manualmente".
Las pruebas de ataque a las reglas están en `tests/rules/auditoria-ataques.test.js` (se ejecutan con `npm run test:rules`).

## Comandos
`npm run build` · `npm run lint` · `npm test` (unitarias) · `npm run test:rules` (emuladores, requiere Java 21) · `npm run dev:emu`.

## ⚠ Reglas de Firestore/Storage: orden de despliegue
Las reglas de `sena-ui` **cierran** `airports/` y las rutas antiguas de Storage (`inspections/**`, `extinguishers/**`), obligan `inspectorUid` en los informes y prohíben crear/eliminar usuarios desde el navegador. El `main` actual **todavía usa** esas rutas y crea usuarios desde el cliente.
**Despliega las reglas (`firebase deploy --only firestore:rules,storage`) SOLO después del merge a `main`** y de desplegar las functions; antes, rompen la producción actual.
