# AUDITORÍA EXTERNA — REVIX (PWA de inspección de extintores)

- **Fecha:** 2026-12-25 · **Rama auditada:** `sena-ui` @ `2d84555` (auditoría en `auditoria/produccion`)
- **Alcance:** código, reglas de Firebase, configuración de PWA/Vercel, estado de producción en **solo lectura**.
- **Reglas que se respetaron:** no se modificó código de la app, no hubo merge/push/deploy, no se escribió ni borró nada en producción, no se muestra ningún valor de clave. Los ataques se probaron **solo en el emulador local**. Lo único que se agregó al repo es `tests/rules/auditoria-ataques.test.js` (pruebas de ataque; `npm test` lo excluye, lo ejecuta `npm run test:rules`).
- **Limitación importante:** el servidor MCP de Playwright no conectó, así que **no se pudo probar nada en un navegador ni en un celular**. Robustez y PWA son análisis de código, y se indica en cada caso.

## VEREDICTO: **NO LISTA para usuarios reales**

El aislamiento entre empresas es sólido y está bien probado. Lo que impide salir a producción es operativo, no de permisos:
(1) **no existe ningún respaldo** de los datos, (2) **una inspección en curso se pierde** si la app se recarga, se cierra o se actualiza, (3) **dos inspectores de la misma empresa se pisan** el borrador, (4) **nadie se entera** de los errores en producción.
Además, **producción corre `main` (código viejo), no esta rama** (ver F-5).

## Resumen por punto

| # | Punto | Estado |
|---|---|---|
| 1a | Aislamiento entre empresas (Firestore/Storage) | **CUMPLE** |
| 1b | Integridad de datos dentro de una empresa (informes, borradores, fotos) | **FALLA** (media) |
| 1c | Rutas legadas abiertas (`airports/`, Storage `inspections/**`, `extinguishers/**`) | **FALLA** (media) |
| 1d | Alta y ciclo de vida de usuarios (cliente, contraseñas, Auth huérfano) | **FALLA** (media) |
| 1e | Claves expuestas (código e historial git) | **CUMPLE** (con nota) |
| 1f | Dependencias vulnerables | **FALLA** (media) |
| 1g | Cabeceras de seguridad HTTP | **FALLA** (baja) |
| 1h | Reglas desplegadas = reglas del repo | **NO VERIFICADO** |
| 2a | Build, lint, tests unitarios y de reglas | **CUMPLE** |
| 2b | Cobertura de flujos críticos y CI | **FALLA** (media) |
| 3a | Sin señal | **FALLA** (media) — parte **NO VERIFICADO** en dispositivo |
| 3b | Señal lenta | **FALLA** (baja) |
| 3c | Doble clic | **CUMPLE** (por código) |
| 3d | Datos vacíos | **NO VERIFICADO** (en navegador) |
| 3e | Datos enormes | **FALLA** (media) — ver punto 5 |
| 3f | Edición simultánea | **FALLA** (alta) |
| 3g | Pérdida de la inspección en curso | **FALLA** (alta) |
| 4a | PWA: actualización en apps instaladas | **FALLA** (alta, ligada a 3g) |
| 4b | PWA: caché | **CUMPLE** (con nota baja) |
| 4c | PWA: modo offline | **NO VERIFICADO** (en dispositivo) |
| 4d | PWA: iOS | **FALLA** (media) |
| 5 | Escala y costo | **FALLA** (media) |
| 6 | Respaldo y restauración | **FALLA** (crítica) |
| 7 | Monitoreo | **FALLA** (alta) |
| — | Producción despliega código distinto al auditado | **FALLA** (alta) |

---

## Stack, roles y flujos (Paso 1)

`CLAUDE.md` **no existía** (se crea en el Paso 4). Stack: React 19 + Vite 8 + Tailwind 4, PWA con `vite-plugin-pwa`, Firebase (Auth, Firestore con caché persistente, Storage, 1 Cloud Function programada, FCM), Vercel (`revix-sooty.vercel.app`), proyecto Firebase `revix-bc8c4`. Roles: `superadmin` (sin org; "modo soporte" de solo lectura), `admin` e `inspector` por `orgId`. Datos sensibles: informes de inspección con valor legal (formato MSER 5.0-12-006), fotos, perfiles (nombre/correo), tokens FCM. Flujos críticos: login → inspección por QR (checklist de 9 ítems, fotos en cola) → informe + PDF; alta de extintores; alta de usuarios; alerta diaria de vencimientos.

---

## 1. Seguridad

### 1a. Aislamiento entre empresas — CUMPLE
- `npm run test:rules` → **44/44 pasan** (`tests/rules/firestore.rules.test.js`, `storage.rules.test.js`).
- Intenté 10 ataques adicionales en el emulador (`tests/rules/auditoria-ataques.test.js`); **todos DENEGADOS**: A1 leer extintores de otra org · A2 `collectionGroup('reports')` · A3/A4 listar `users` (completo o por `orgId` ajeno) · A5 leer `airports/` de otra org · A6/A7 reescribir el perfil de un admin de otra org o del superadmin · A8 auto-ascenso a superadmin · A9 cuenta sin perfil creándose superadmin · A10 cuenta sin perfil leyendo una org. En Storage: S4 (cuenta sin perfil) y S5 (otra org) no leen fotos de `organizations/orgA/`.
- Permisos de rol validados en el servidor: `firestore.rules:7-32` (funciones), `:54` extintores solo admin, `:81-99` usuarios.

### 1b. Integridad dentro de una misma empresa — FALLA (media)
Resultado de los ataques permitidos en el emulador:
| Id | Intento | Resultado |
|---|---|---|
| B1 | Un inspector crea un informe con `inspectorName`/`inspectorUid` de otra persona, fecha falsa y `orgId` distinto en el cuerpo | **PERMITIDO** |
| B4 | Un admin modifica el contenido de un informe ya emitido | **PERMITIDO** |
| B5 | Un admin borra un informe emitido | **PERMITIDO** |
| B6 | Un inspector cambia su propio `name` a "Admin A" (el nombre se copia a los informes) | **PERMITIDO** |
| S1 | Un inspector sobrescribe una foto de inspección ya subida por otro | **PERMITIDO** |

Causa: `firestore.rules:57-62` y `storage.rules:40-45` no validan campos, autoría ni inmutabilidad. Además `inspectorUid` **siempre queda vacío**: `InspectSession.jsx:175` usa `profile.uid`, pero el perfil se crea sin ese campo (`NewUserForm.jsx:33-38`), así que el informe solo guarda el nombre en texto libre.
**Qué pasaría:** un informe firmado se puede alterar o borrar sin dejar rastro, y no hay forma de demostrar quién lo hizo. Para un formato de inspección con valor legal es serio.
**Corrección:** en reglas, exigir `request.resource.data.inspectorUid == request.auth.uid`, `orgId == {orgId}` y `createdAt == request.time` al crear; prohibir `update`/`delete` de informes (o marcar `status: 'anulado'` en lugar de borrar); guardar `uid` en el perfil o usar `request.auth.uid` directamente; en Storage permitir solo `create` (no `update`) en `inspections/`.

### 1c. Rutas legadas abiertas — FALLA (media)
- S2: un usuario de **otra empresa** lee fotos legadas `inspections/EYP/old.jpg` → **PERMITIDO**. S3: una **cuenta sin perfil** también → **PERMITIDO**. Causa: `storage.rules:47-54` (`allow read: if isAuth()`).
- C2: un usuario **desactivado** (`active:false`) sigue leyendo `airports/…` → **PERMITIDO**. Causa: `firestore.rules:105-109` no llama a `isActiveUser()`.
- No pude contar cuántos archivos legados existen en producción (sin acceso al bucket): **NO VERIFICADO**, pero el README documenta la migración `airports → organizations`, así que es probable que existan.
**Qué pasaría:** cualquier persona con una cuenta de Auth (ver 1d) puede leer fotos de extintores/inspecciones de todos los aeropuertos migrados.
**Corrección:** una vez confirmada la migración, borrar ambas reglas (`allow read: if false`) y las rutas `airports/`; mientras tanto exigir rol y `orgId`.

### 1d. Alta y ciclo de vida de usuarios — FALLA (media)
- Las cuentas se crean **desde el navegador** con `createUserWithEmailAndPassword` en una app secundaria (`NewUserForm.jsx:13,32`). Eso solo funciona si el **registro público de Auth está abierto**: cualquiera con la API key (pública por diseño) puede crear cuentas. Sin perfil no accede a datos (A9/A10), pero sí a las rutas legadas de 1c. **NO VERIFICADO en producción** (probarlo implicaría escribir en Auth); es una inferencia directa del diseño.
- Contraseña temporal "mínimo 6 caracteres" (`NewUserForm.jsx:75`), sin verificación de correo, sin MFA para el superadmin (cuenta que ve todas las empresas).
- Crear usuario no es atómico (`NewUserForm.jsx:32-33`): si falla `setDoc` tras crear la cuenta, queda una cuenta huérfana y el correo ya no se puede reusar ("Correo ya registrado").
- "Eliminar usuario" solo borra el perfil (`UserManagement.jsx:59`); la cuenta de Auth sigue existiendo y bloquea reusar el correo.
**Corrección:** crear/borrar usuarios con una Cloud Function callable (Admin SDK) que valide rol y org, haga ambas escrituras y fuerce cambio de contraseña; desactivar el registro público; política de contraseña ≥10; MFA para superadmin.

### 1e. Claves expuestas — CUMPLE (con nota)
- Búsqueda en el árbol actual y en **todo el historial** (80 commits, `git log --all -G`): no hay claves privadas, cuentas de servicio, `.pem`/`.p12` ni tokens (`ghp_`, `sk-`). `.gitignore:229-238` bloquea `.env*`, `*serviceAccount*.json`, `secrets/`.
- El historial contiene un archivo `env` (commit `93e32eb`, borrado en `89d77ac`) y credenciales en `src/firebase.js`/`UserManagement.jsx`: **solo los 6 valores `VITE_FIREBASE_*` de configuración web**, que Firebase define como públicos. No se muestran valores. Hoy la misma configuración sigue en `public/firebase-messaging-sw.js:3-10`.
- **Nota:** que la API key sea pública solo es seguro si está restringida por dominio/API en Google Cloud. **NO VERIFICADO** (sin acceso a la consola).

### 1f. Dependencias vulnerables — FALLA (media)
`npm audit --omit=dev`: **20 vulnerabilidades (3 críticas, 9 altas, 7 moderadas, 1 baja)** en la app y **15 (1 crítica, 2 altas, 12 moderadas)** en `functions/`. Directas: `firebase` (alta, arreglo en 13.x), `react-router-dom` (alta), `vite` (crítica), `vite-plugin-pwa`. Casi todas son de servidor de desarrollo, SSR o Windows (`vite`/`launch-editor`, `cross-spawn`, `react-router` SSR, `websocket-driver`, `dompurify` vía `jspdf`), de baja explotabilidad en una SPA ya compilada; no encontré usos de `jsPDF.html()` ni de SSR. Aun así, `@grpc/grpc-js` y `@firebase/firestore` llegan al cliente/función.
**Corrección:** `npm audit fix` en ambas carpetas, subir `firebase`, `firebase-admin`, `firebase-functions`; repetir pruebas; activar Dependabot.

### 1g. Cabeceras HTTP — FALLA (baja)
`curl -D -` a producción: solo `Strict-Transport-Security`. Faltan `Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy` (`vercel.json` solo tiene un rewrite). **Qué pasaría:** la app se puede incrustar en un iframe ajeno (clickjacking) y no hay defensa extra contra XSS. **Corrección:** bloque `headers` en `vercel.json`.

### 1h. Reglas desplegadas = reglas del repo — NO VERIFICADO
La CLI de gcloud no tiene sesión y `firebase` no expone el ruleset publicado. Todas las pruebas de 1a aplican **al archivo del repo**. Compruébalo en consola (ver "Lo que debes probar tú").

---

## 2. Pruebas

### 2a. Build, lint, tests — CUMPLE
- `npm run build` → éxito en 4.9 s. Aviso: un solo chunk de **1,440 kB (427 kB gzip)** y `INEFFECTIVE_DYNAMIC_IMPORT` de `firebase/app`.
- `npm run lint` → 0 errores, **15 avisos** (hooks con dependencias faltantes en `InspectSession.jsx:115`, `AlertsBanner.jsx:17`, `UserManagement.jsx:23`; variables sin usar).
- `npm test` → **10 archivos, 67 tests, todos pasan**.
- `npm run test:rules` → **2 archivos, 44 tests, todos pasan** (Java 21 + emuladores).

### 2b. Flujos críticos sin cobertura — FALLA (media)
No hay pruebas de: **`InspectSession`** (guardar/retomar/finalizar, deduplicar QR, borrador), **`AuthContext`** (perfil, modo soporte, arranque sin red), **`NewUserForm`/`UserManagement`**, **`Dashboard`/`Reports`/`ExtinguisherList`**, rutas protegidas (`App.jsx:20-27`), la Cloud Function programada de extremo a extremo (`functions/index.js`; solo hay prueba de la lógica pura) ni la actualización del service worker. No hay pruebas de integración/E2E ni **CI** (no existe `.github/`). `docs/CHECKLIST_OFFLINE.md` es una lista manual sin registro de haberse ejecutado.
**Corrección:** pruebas de componente con emulador para `InspectSession` y `AuthContext`, un E2E con Playwright, y un workflow que corra `build`, `lint`, `test` y `test:rules` en cada PR.

---

## 3. Robustez

### 3a. Sin señal — FALLA (media); lo demás NO VERIFICADO en dispositivo
Bien resuelto por diseño: caché persistente (`firebase.js:64-66`), `commit()` no bloquea tras 4 s (`offlineWrite.js:11-26`), cola de fotos en IndexedDB con reintentos (`photoQueue.js`), indicador de pendientes (`SyncStatus.jsx`). Fallas:
1. **Éxito falso:** `commit()` devuelve `'queued'` y muestra "Guardado — se sincronizará" aunque luego el servidor rechace la escritura; solo hace `console.error` (`offlineWrite.js:13-14`). Un informe encolado sin red que las reglas rechacen después (org desactivada, usuario bloqueado, documento > 1 MiB) **se pierde sin aviso**.
2. **Pantalla en blanco:** `AuthContext.jsx:21` hace `await getDoc(perfil)` sin `try/catch`; si falla (sin red y sin caché, o permiso), `setLoading(false)` nunca se ejecuta y `{!loading&&children}` (`:58`) deja la app en blanco permanente.
3. **Spinner infinito:** `ExtinguisherList.jsx:39-40` y `Reports.jsx:24` usan `.then` sin `.catch`; si la consulta falla, `loading` queda en `true` para siempre.
**Corrección:** reportar en la UI el rechazo diferido (`onSnapshot` con `includeMetadataChanges` o un contador de "escrituras fallidas"); `try/catch/finally` en el arranque; `.catch` con mensaje y botón "Reintentar".

### 3b. Señal lenta — FALLA (baja)
Un solo bundle de 427 kB gzip se descarga antes de mostrar nada (`dist/assets/index-*.js`); el SW lo precachea tras la primera visita, así que el costo es sobre todo la primera carga. **Corrección:** `React.lazy` por ruta y separar `firebase`.

### 3c. Doble clic — CUMPLE (por código, no probado en navegador)
Los botones críticos se deshabilitan durante el guardado: `InspectSession.jsx:646` (`disabled={saving}`), `ExtinguisherForm.jsx:203`, `NewUserForm.jsx:110`. Nota baja: la unicidad del serial se comprueba en el cliente (`ExtinguisherForm.jsx:42-51`) y no es atómica; dos admins (o uno sin red) pueden crear seriales duplicados.

### 3d. Datos vacíos — NO VERIFICADO
Hay guardas de división (`Dashboard.jsx:49`, `InspectSession.jsx` `progress`), pero no se probó la pantalla con una org sin extintores/informes en navegador.

### 3e. Datos enormes — FALLA (media)
Sin paginación (ver punto 5). Además cada informe es **un solo documento** con todos los ítems (`InspectSession.jsx:172-180`): con un ítem de muestra mide ≈ 500 B, así que el tope de 1 MiB cae cerca de ~2,000 extintores por informe, menos con novedades largas (estimación, no medido en producción). Al superarlo, la escritura falla (y por 3a-1 puede fallar sin avisar).

### 3f. Edición simultánea — FALLA (alta)
El borrador es **un único documento por organización**: `paths.js:21` → `organizations/{orgId}/drafts/current`.
- Dos inspectores de la misma empresa (o la misma persona en dos sedes) se sobrescriben el borrador con "Guardar sesión" (`InspectSession.jsx:182`); las reglas lo permiten (B2/B3 en el emulador: **PERMITIDO**).
- "Retomar" (`:197`) restaura la sesión que sea, sin comprobar `inspectorUid`; el inspector B puede terminar una inspección del A, y `handleFinish` borra el borrador al terminar (`:269`) aunque sea ajeno.
- El resto del modelo es "última escritura gana" (ediciones de extintor), aceptable para este volumen.
**Corrección:** `drafts/{uid}_{siteId}`; reglas que solo dejen leer/escribir el propio.

### 3g. Pérdida de la inspección en curso — FALLA (alta)
Los extintores ya inspeccionados viven solo en estado de React (`inspected`, `InspectSession.jsx:65`). Se persisten **únicamente** al pulsar "Guardar sesión" (`:178`); no hay autoguardado ni `localStorage`/IndexedDB (búsqueda en `src/`: ninguna coincidencia). Se pierden si: el sistema operativo descarta la pestaña (iOS lo hace con frecuencia al usar la cámara o recibir una llamada), el celular se queda sin batería, el usuario cierra o recarga, **o llega una versión nueva** (ver 4a).
**Qué pasaría:** un inspector con 80 extintores revisados pierde el trabajo del día y no queda rastro. **Corrección:** autoguardar el borrador tras cada extintor guardado (la escritura ya es offline-safe) y avisar antes de salir (`beforeunload`).

---

## 4. PWA

### 4a. Actualización en apps instaladas — FALLA (alta)
`vite.config.js:11,29-30` usa `registerType:'autoUpdate'`, `skipWaiting:true`, `clientsClaim:true` y `main.jsx:6-10` hace `window.location.reload()` en **cada** `controllerchange`. Las apps instaladas se actualizan solas (bien), pero **recargan la página sin avisar** en cuanto hay un despliegue: en mitad de una inspección eso destruye `inspected` (3g). También recarga en la primera instalación. **Corrección:** `registerType:'prompt'`, mostrar "Hay una versión nueva — Actualizar" y no recargar mientras haya una inspección abierta; con el autoguardado de 3g el riesgo cae.

### 4b. Caché — CUMPLE (nota baja)
Producción: `sw.js`, `manifest.webmanifest`, `index.html` y `firebase-messaging-sw.js` se sirven con `Cache-Control: public, max-age=0, must-revalidate` (curl), así que el SW nuevo se detecta. Los chunks con hash se precachean (`globPatterns`). Nota baja: `vercel.json:2` reescribe **todo** a `index.html`; un `/assets/viejo.js` inexistente responde **200 con HTML** (comprobado con curl), de modo que un cliente con chunk obsoleto recibe un error de MIME en vez de un 404 claro.

### 4c. Modo offline — NO VERIFICADO
Por código está bien armado (`navigateFallback`, caché persistente, cola de fotos), pero no hay evidencia de ejecución en dispositivo. Pasos en "Lo que debes probar tú".

### 4d. iOS — FALLA (media)
- `useNotifications.js:19` llama a `Notification.requestPermission()` **automáticamente al iniciar sesión**, sin gesto del usuario; iOS solo lo permite desde un toque y solo en la PWA instalada. Resultado: **las alertas push no llegarán a iPhone**.
- Un solo token por usuario (`useNotifications.js:35`): quien usa dos dispositivos solo recibe en el último.
- Metaetiquetas iOS presentes (`index.html:13-17`); cámara/QR en PWA instalada de iOS **NO VERIFICADO**. En Safari sin instalar, iOS puede borrar IndexedDB (cola de fotos y escrituras pendientes) tras ~7 días sin uso.
**Corrección:** pedir permiso desde un botón "Activar avisos"; guardar tokens en un arreglo por dispositivo.

---

## 5. Escala y costo — FALLA (media)

- **Sin paginación ni `limit`:** cada pantalla relee la colección completa con `getDocs` (que va al servidor aunque haya caché): `Reports.jsx:24` (todos los informes, cada uno con su arreglo `items`), `ExtinguisherList.jsx:39`, `Dashboard.jsx:34`, `AlertsBanner.jsx:23`, `InspectSession.jsx:78`, `SitesManager.jsx:125`. Dashboard + banner leen los extintores **dos veces** por visita.
- Estimación (no medida): 1,000 extintores × 20 usuarios × 10 aperturas del inicio al día ≈ **400 mil lecturas/día**; a la tarifa pública de Firestore son centavos al día, así que el **costo es bajo**; el problema real es **latencia y datos descargados** al crecer (Reports crece sin límite).
- La alerta diaria lee **todos los usuarios y todos los extintores** de todas las orgs (`runAlerts.js:6-17`): crece lineal; aceptable ahora.
- **Índices — CUMPLE:** ninguna consulta mezcla filtro en un campo con orden en otro; son de un solo campo (`Dashboard.jsx:35-37` rango+orden sobre `date`; `ExtinguisherForm.jsx:42`; `UserManagement.jsx:34`; `ExtinguisherDetail.jsx:61-65` con `limit(20)`). No hace falta `firestore.indexes.json`.
- Cada lectura/escritura de miembro cuesta 1-2 lecturas extra por `get()` en las reglas (`firestore.rules:8,24`): menor.
**Corrección:** `limit` + paginación por cursor en Informes e Inventario; suscripción (`onSnapshot`) en vez de relecturas; contadores agregados para el Dashboard.

---

## 6. Respaldo — FALLA (crítica)

Evidencia (CLI de Firebase, solo lectura, proyecto de producción):
- `firebase firestore:databases:list` → `pointInTimeRecoveryEnablement: POINT_IN_TIME_RECOVERY_DISABLED`, `versionRetentionPeriod: 3600s` (1 hora), `deleteProtectionState: DELETE_PROTECTION_DISABLED`.
- `firebase firestore:backups:schedules:list` → `[]` · `firestore:backups:list` → `{}`.
- Versionado del bucket de Storage: **NO VERIFICADO** (`gsutil` sin sesión).
- No hay procedimiento de restauración documentado (búsqueda en `README.md`, `SETUP.md`, `docs/`).

**Qué pasaría:** un admin con permiso de borrado (`firestore.rules:54,61`), un bug o una cuenta comprometida puede eliminar extintores e informes y, pasada **una hora**, no hay forma de recuperarlos. Son registros de inspección con valor legal.
**Corrección:** activar PITR (7 días), programar copias diarias (`gcloud firestore backups schedules create`), activar protección contra borrado, versionado y retención en el bucket, y **ensayar una restauración** a una base de pruebas; documentar el procedimiento.

---

## 7. Monitoreo — FALLA (alta)

- Cliente: sin Sentry/Crashlytics, sin `ErrorBoundary`, sin `window.onerror`/`unhandledrejection` (búsqueda en `src/`: ninguna). Los errores solo van a `console.error`; un error de render deja la pantalla en blanco.
- Función programada (`functions/index.js:14`): `runExpiryAlerts` (`runAlerts.js:12-50`) no aísla errores por organización: si una falla, **se abortan las demás** y lo único que queda es el log por defecto de Cloud Logging.
- Alertas de Cloud Monitoring/uptime: **NO VERIFICADO** (`gcloud alpha` no instalado, sin sesión). No hay evidencia en el repo de ninguna.
**Qué pasaría:** si el cliente falla en el celular de un inspector, o la alerta diaria deja de enviar, el responsable se entera por una queja de un cliente, no antes.
**Corrección:** Sentry (o Firebase Crashlytics para web) + `ErrorBoundary`; `try/catch` por org en la función y un correo/Slack cuando `sent == 0` o hay error; política de alertas de Cloud Monitoring sobre errores de la función; chequeo de disponibilidad del sitio.

---

## Hallazgo transversal — Producción no es esta rama — FALLA (alta)

`https://revix-sooty.vercel.app/manifest.webmanifest` sirve "REVIX - Inspección **ARFF**", color `#0F172A`; esta rama define "Inspección de Extintores", `#EEE9DD` (`vite.config.js:15,19`). `main` coincide con lo desplegado (`git show main:vite.config.js`) y `sena-ui` lleva **45 commits** más. Por tanto: (a) lo auditado aquí **no es lo que usan hoy los usuarios**; (b) no sé qué reglas de Firestore/Storage están publicadas (1h), y el modelo multiempresa solo existe en esta rama. Desplegar `sena-ui` sin plan implica migrar `airports → organizations` y publicar reglas nuevas **antes** o al mismo tiempo, o los usuarios actuales quedarán sin acceso de escritura (`firestore.rules:104-110`).

---

## Fallas ordenadas por gravedad

| # | Gravedad | Falla | Referencia | Estado tras corrección |
|---|---|---|---|---|
| 1 | **Crítica** | Sin respaldos: PITR apagado, 0 copias programadas, retención 1 h, sin protección de borrado | §6 | **HECHO EN CONSOLA** (25/12/2026): PITR de 7 días, copia diaria con retención de 7 días y protección contra borrado; Storage ya tenía papelera de 7 días. **Restauración probada** (26/12/2026): copia diaria de las 19:44 UTC restaurada en `prueba-restauracion`, datos verificados y base eliminada |
| 2 | **Alta** | La inspección en curso vive solo en memoria y la app se recarga sola al actualizarse | §3g, §4a | **CORREGIDO** (`20a31bd` IndexedDB, `4ff234a` aviso de versión) |
| 3 | **Alta** | Borrador único por organización: los inspectores se pisan; se retoma/borra el de otro | §3f | **CORREGIDO** (`0db29f7`) — `drafts/{uid}` |
| 4 | **Alta** | Sin monitoreo de errores (cliente ni función); función sin aislamiento por org | §7 | **PARCIAL** — `runAlerts` aísla por organización (`aa89c79`). **HECHO EN CONSOLA** (26/12/2026): alerta por correo de errores en Cloud Functions, con el filtro verificado sobre las cuatro functions. **PENDIENTE (opcional)**: Sentry en el cliente |
| 5 | **Alta** | Producción corre `main`, no la rama auditada; reglas desplegadas desconocidas | transversal, §1h | **PENDIENTE EN CONSOLA** — hacer merge a `main` y desplegar (ver orden en CLAUDE.md) |
| 6 | Media | Informes forjables/alterables/borrables; `inspectorUid` siempre vacío | §1b | **CORREGIDO** (`42b24d3`). **NO APLICADO**: B6 (el inspector puede cambiar su `name`); la identidad del informe la fija `inspectorUid` |
| 7 | Media | Rutas legadas de Storage y `airports/` abiertas (también a usuarios desactivados) | §1c | **CORREGIDO en el repo** (`0a67b02`); las reglas se despliegan **después** del merge a `main` |
| 8 | Media | Alta de usuarios desde el cliente: registro abierto, contraseña de 6, Auth huérfano | §1d | **CORREGIDO en el repo** (`1f85050`); **HECHO EN CONSOLA** (26/12/2026): functions desplegadas y registro público desactivado |
| 9 | Media | Éxito falso offline, pantalla en blanco al arrancar si falla el perfil | §3a | **CORREGIDO** (`4beee80` estado honesto, `aa89c79` error de perfil) |
| 10 | Media | Sin paginación (Informes sin límite); informe en un solo documento (≈2,000 ítems) | §5, §3e | **NO APLICADO** — paginación y partición del informe: fuera del alcance de esta ronda |
| 11 | Media | Dependencias con 3+1 críticas y 11 altas; sin CI; flujos críticos sin pruebas | §1f, §2b | **CORREGIDO** — dependencias (`614dfce`, `edd8e0c`, `7abf4f4`, `fbfd072`), CI (`1354720`), pruebas nuevas en cada commit. Quedan 4 moderadas en producción (build-time, `vite-plugin-pwa`/`workbox-build`) |
| 12 | Media | Push no funciona en iOS (permiso sin gesto); un token por usuario | §4d | **NO APLICADO** — push en iOS no estaba en el alcance |
| 13 | Baja | Sin CSP/X-Frame-Options; asset inexistente devuelve 200; spinner infinito; serial duplicable; bundle de 427 kB; 15 avisos de lint | §1g, §4b, §3a, §3c, §3b, §2a | **PARCIAL** — cabeceras y CSP en reporte (`1354720`), spinner con límite de 15 s (`aa89c79`). **NO APLICADO**: assets 404, serial duplicable, bundle, lint |

## Lo que debes probar tú manualmente

1. **Confirmar qué está publicado:** Firebase Console → Firestore → Reglas y Storage → Reglas: ¿incluyen `organizations/{orgId}` y `isSuperAdmin()`? Compáralas con `firestore.rules`/`storage.rules`.
2. **Registro abierto:** Console → Authentication → Settings → User actions: ¿"Enable create (sign-up)" está activo? Y en Google Cloud → Credenciales: ¿la API key web está restringida a tu dominio?
3. **Pérdida de inspección:** en un celular real, inspecciona 3 extintores **sin** pulsar "Guardar sesión", y (a) cierra y reabre la app, (b) bloquea la pantalla 5 min, (c) con la app abierta haz un despliegue de prueba en una vista previa. Anota si se pierde.
4. **Borrador compartido:** con dos celulares y dos inspectores de la misma empresa, guarda sesión en ambos; retoma en el segundo.
5. **Sin señal (CHECKLIST_OFFLINE.md):** modo avión → abrir app, inspeccionar con foto, finalizar, volver la señal. Luego repite con **señal mala** (red limitada a 2G). Comprueba que el informe llega y que las fotos suben.
6. **Cierre de sesión sin red:** instala la app, inicia sesión, borra los datos del sitio, pon modo avión y ábrela: ¿queda en blanco?
7. **iPhone:** instalar en pantalla de inicio, iniciar sesión, probar la cámara QR y ver si pide permiso de notificaciones.
8. **Respaldo:** en Firebase Console → Firestore → Disaster recovery, comprueba el estado y, tras activar PITR/copias, **restaura una copia en una base de pruebas**.
9. **Alerta diaria:** ejecuta la función una vez en el emulador (`npm run emu:alerts`) y revisa en producción el registro de Cloud Functions a las 6:00 a. m. del día siguiente.
10. **Tamaño de informe:** crea una inspección de ~300 extintores con novedades largas y confirma que el informe se guarda y el PDF se genera.

---

## Cómo reproducir la evidencia

```
npm run build · npm run lint · npm test · npm run test:rules          # 2a, 1a, 1b, 1c
npm audit --omit=dev    (en la raíz y en functions/)                  # 1f
git log --all -G'(private_key|BEGIN .*PRIVATE|AIza...)' --name-only   # 1e
curl -sD - https://revix-sooty.vercel.app/{,sw.js,manifest.webmanifest,assets/x.js}   # 1g, 4b, transversal
firebase firestore:databases:list|backups:schedules:list --project revix-bc8c4 --json # 6 (solo lectura)
```


---

## Notas de corrección

- **Borradores (tarea 3):** el borrador pasó de `organizations/{orgId}/drafts/current` (uno por empresa) a `organizations/{orgId}/drafts/{uid}`. Los borradores que existan en la ruta antigua son datos de prueba: el código dejó de leerlos y no se migran.

- **Informes (tarea 4):** la app nunca actualiza un informe después de crearlo (las fotos usan ruta determinista y no tocan el informe), así que `update` quedó denegado para todos. `create` exige `inspectorUid == auth.uid` y miembro activo de esa empresa; `delete` solo admin de la empresa o superadmin. Los informes anteriores sin `inspectorUid` siguen legibles.
- **Usuarios (tarea 5):** crear/desactivar/eliminar solo por Cloud Functions (`createOrgUser`, `setOrgUserDisabled`, `deleteOrgUser`); las reglas de `users` ya no permiten create ni delete desde el navegador. Contraseña mínima: 10.
- **Storage legado (tarea 8):** ningún código lee fotos por ruta; las fotos migradas se muestran con download URL (con token), que no depende de las reglas. Por eso `airports/`, `inspections/**` y `extinguishers/**` se cerraron del todo.
- **Dependencias (tarea 9)** — antes → después: producción 20 (1 baja, 7 moderadas, 9 altas, 3 críticas) → **4 moderadas**; todo el repo 44 (3/26/12/3) → **17** (16 moderadas, 1 alta, en herramientas de desarrollo); `functions/` 15 (12 moderadas, 2 altas, 1 crítica) → **0**. Sin `--force`. Pendiente por riesgo: `firebase-tools` 16 exige Java 25 (se mantiene 15); `vite-plugin-pwa` solo ofrece "arreglo" bajando de versión.
