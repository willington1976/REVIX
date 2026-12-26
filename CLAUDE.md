# REVIX — notas para Claude

PWA de inspección de extintores (React 19 + Vite + Firebase + Vercel). Multiempresa: `superadmin` / `admin` / `inspector` por `orgId`.

## Auditoría externa
Existe una auditoría de producción en [`AUDITORIA.md`](AUDITORIA.md) (2026-12-25), con la columna "Estado tras corrección".
Estado actual (rama `sena-ui`): corregidas en el repo la inspección en curso (IndexedDB), el aviso de actualización, el borrador por usuario, los informes íntegros, los usuarios por Cloud Functions, errores visibles, estado offline honesto, rutas antiguas cerradas, dependencias, CI y cabeceras. **Siguen pendientes (consola, no código):** respaldos/PITR, monitoreo externo, desactivar el registro público de Auth, y que producción despliegue desde la rama correcta.
Las pruebas de ataque a las reglas están en `tests/rules/auditoria-ataques.test.js` (se ejecutan con `npm run test:rules`).

## Convenciones de interfaz (correcciones de pruebas reales, 2026-12-26)
- Sin `alert()` ni `confirm()` (lo vigila `src/test/no-dialogs.test.js`): error de campo con `FieldError` / `Field error=`, error de una acción con `ErrorNote` junto al botón, éxito con `toast()`.
- Nunca mostrar ids internos (extintor ni organización): usar placa (o serial), zona y `orgName` (queda `''` mientras carga, nunca el id). Nombres de PDF con `reportTitle()`.
- Contadores con `plural(n, singular, plural)` (`src/utils/plural.js`), que devuelve solo la palabra.
- El vencimiento `expiryDate` se llama "Recarga" en pantalla (el campo no cambia; el PDF del informe tampoco).
- Listas de extintores con `byPlaca` (orden natural por placa o serial).
- Alerta de Hoy: cuenta extintores (no vencimientos), cada uno en su peor estado; con más de 5 en un estado, resumen por causa, 5 críticos y "Ver todos" (`/extinguishers?filter=expired|warning`).
- Etiquetas QR: un solo diseño en `src/utils/qrLabels.js` (individual y por lote desde Inventario, admin/superadmin y nunca en modo soporte; como el superadmin solo ve inventario en modo soporte, en la práctica es del admin). `scripts/import-inventario.mjs` conserva su diseño viejo (con id de organización).
- Contraseñas: mínimo 10 en toda la app y en `createOrgUser`, que reutiliza cuentas de Auth sin perfil en `users`.
- Pruebas de componentes: `src/test/dom.js` (jsdom) y `src/test/pdfQr.js` (decodifica los QR de un PDF).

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

## Carga de inventario desde JSON
`scripts/import-inventario.mjs` reemplaza el inventario de `organizations/EYP` (Aeropuerto El Alcaraván) con 104 extintores de un JSON, ajusta las zonas de la sede y genera `QR_Alcaravan.pdf` junto al JSON. **Ya se ejecutó en producción**; si hay extintores importados, aborta.
```bash
# cuenta de servicio y JSON fuera del repo; el JSON nunca se sube a git
export FIREBASE_SERVICE_ACCOUNT="C:/ruta/revix-sa.json"
node scripts/import-inventario.mjs "D:/Descargas/extintores.json"          # simulación
node scripts/import-inventario.mjs "D:/Descargas/extintores.json" --apply  # BORRA informes, borradores, extintores y fotos de la org
```
Producción (`main`) aún lee `airports/EYP`: el inventario importado se ve desde `sena-ui`.
