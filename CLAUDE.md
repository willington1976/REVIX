# REVIX — notas para Claude

PWA de inspección de extintores (React 19 + Vite + Firebase + Vercel). Multiempresa: `superadmin` / `admin` / `inspector` por `orgId`.

## Auditoría externa
Existe una auditoría de producción en [`AUDITORIA.md`](AUDITORIA.md) (2026-12-25), con la columna "Estado tras corrección".
Estado actual: corregidas en el repo la inspección en curso (IndexedDB), el aviso de actualización, el borrador por usuario, los informes íntegros, los usuarios por Cloud Functions, errores visibles, estado offline honesto, rutas antiguas cerradas, dependencias, CI y cabeceras. **Hecho en consola:** en Firestore, PITR (7 días), copia diaria con retención de 7 días y protección contra borrado (25/12/2026); Storage ya tenía papelera de 7 días; restauración probada (26/12/2026: copia diaria de las 19:44 UTC en la base aparte `prueba-restauracion`, datos verificados en `organizations/EYP/extinguishers` y `airports`, base eliminada después); alerta por correo "REVIX: errores en Cloud Functions" en Cloud Monitoring, con el filtro verificado sobre las cuatro functions (26/12/2026). **Pendiente y opcional:** Sentry para el frontend ([`docs/SEGURIDAD.md`](docs/SEGURIDAD.md) 3.1).
Las pruebas de ataque a las reglas están en `tests/rules/auditoria-ataques.test.js` (se ejecutan con `npm run test:rules`).

## Seguridad (rama `seguridad`, 2026-12-26)
Pasos de consola del usuario, en orden y con casillas: [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md). Claude no los ejecuta.
- **App Check** (`src/firebase.js`): solo si existe `VITE_RECAPTCHA_SITE_KEY`. Las callable lo exigen solo con `ENFORCE_APP_CHECK=true` en `functions/.env` (apagado).
- **Sentry** (`src/lib/monitoring.js`): solo si existe `VITE_SENTRY_DSN`. Sin usuario, sin migas y con `scrubEvent`: no agregar datos personales. Se queda en `@sentry/react` 10.x (la 11 quita `sendDefaultPii`).
- **CSP aplicada** (`vercel.json`): un origen o SDK nuevo se agrega allí y en `tests/config/csp.test.js`. Un cambio solo de `vercel.json` no llega a las PWA instaladas (cachean `index.html` con sus cabeceras) si no cambia también el build.
- **Auth** usa `initializeAuth` sin `popupRedirectResolver`: si algún día hay login con Google u otro popup, hay que pasarlo y abrir la CSP (`apis.google.com`, iframe de `authDomain`).
- `tests/rules/compilador.test.js` falla si `firestore.rules` compila con avisos.

## Permisos por rol
| Acción | superadmin | admin (su empresa) | inspector (su empresa) |
|---|---|---|---|
| Ver empresas | todas | la suya | la suya |
| Crear empresas o cambiar su sector | sí | no | no |
| Desactivar, reactivar o eliminar empresas | sí (por functions) | no | no |
| Editar datos de la empresa | sí | sí (con plantilla oficial: ni nombre, ni NIT, ni encabezado) | no |
| Editar logo, clave, versión, fecha y cargos | sí | solo sin plantilla oficial | no |
| Plantillas oficiales, asignarlas y código OACI | sí | no (lee la suya) | no (lee la suya) |
| Editar el Líder de Estación | sí | sí | no |
| Ver sedes, extintores e informes | todas (soporte: solo lectura en pantalla) | sí | sí |
| Gestionar sedes | según reglas (la pantalla no, en soporte) | sí | no |
| Registrar, editar y eliminar (recuperable) extintores | no (ni por reglas) | sí | sí |
| Restaurar o eliminar definitivamente un extintor | no | sí | no |
| Ver el archivo de eliminados definitivamente | sí (por reglas; sin pantalla) | sí | no |
| Ver el historial de cambios de un extintor | sí | sí | sí |
| Inspeccionar y emitir informes | no | sí | sí |
| Editar informes | no | no | no |
| Borrar informes | según reglas | sí | no |
| Ver usuarios | todos | los de su empresa | solo su perfil |
| Crear usuarios | cualquiera | admin e inspector | no |
| Cambiar rol o trasladar usuarios | sí | no | no |
| Desactivar / eliminar usuarios | todos menos él mismo | solo inspectores, nunca él mismo | no |

Desactivar y eliminar se validan en `functions/users.js` (la fuente de verdad); las reglas impiden que el admin cambie desde el navegador el perfil de otro admin. Con la empresa inactiva sus usuarios no escriben nada. Las `functions` y las reglas de Firestore de este cambio (rama `admin-eliminar`) **ya están desplegadas en producción** (26/12/2026).

## Extintores: escritura e historial inalterable (rama `permisos-inspector`)
**Regla: toda escritura de un extintor lleva su registro de cambio, en el mismo lote.** Sin él las reglas la rechazan.
- Desde el navegador, solo con `writeExtinguisher` (`src/lib/extinguisherWrite.js`): `create`, `update`, `delete`, `restore`. Escribe solo los campos que cambiaron. Nunca `setDoc`/`updateDoc` directos (tampoco para la URL de las fotos, en `photoSync.js`). Funciona sin conexión.
- En una function (Admin SDK, sin reglas), con `logChange` (`functions/changeLog.js`) y `byName` "Sistema: …" (importación, deshacer importación, normalización, actualización del catálogo).
- `extinguishers/{id}/changes/{changeId}`: `action`, `by`, `byName`, `at` (hora del servidor), `changes` `{campo: {from, to}}`, `reason` opcional. El extintor guarda `lastChangeId`. Solo se crean; nadie los edita ni borra desde el cliente.
- Las reglas exigen un registro nuevo del mismo uid (`at == request.time`) que liste cada campo cambiado. **No comprueban los valores `from`/`to` ni `byName`** (los pone la app; `by` sí es seguro).
- Campos de sistema que nadie cambia: `orgId`, `createdAt`, `createdBy`, `importId`.
- **Eliminar** marca `deleted`, `deletedAt`, `deletedBy`. Todo lo que lea extintores debe excluirlos (`notDeleted`, `src/utils/deleted.js`): Inventario, Hoy, inspección, etiquetas, alertas. Su serial y placa no se reutilizan (`deletedClash`; también la importación). **Restaurar** y **eliminar definitivamente** (solo admin): Inventario → "Eliminados" → ficha. Ver "Archivo de eliminados definitivamente".
- Eliminar sede sigue contando los eliminados (se podrían restaurar).

### Archivo de eliminados definitivamente (rama `ajustes-varios`)
- "Eliminar definitivamente" va en **un solo lote** (`src/lib/purgeExtinguisher.js`): crea `organizations/{orgId}/purgedExtinguishers/{extId}` (copia exacta del documento, `purgedBy`, `purgedByName`, `purgedAt` y `reason` opcional) y borra el extintor. La subcolección `changes` se conserva.
- **Reglas:** borrar un extintor exige admin de la organización activa y que el archivo exista al final del lote (`existsAfter`, con su uid y la hora de esa escritura). El archivo solo se crea en ese lote, con los mismos datos; nadie lo edita ni lo borra desde el cliente; lo leen el admin de la organización y el superadmin.
- Se archiva `snap.data()` tal cual: si se le añade o cambia un campo, las reglas lo rechazan.
- Vista: Inventario → "Eliminados" → "Eliminados definitivamente" (`components/PurgedList.jsx`), solo lectura.
- **Falta (lo hace el usuario):** `firebase deploy --only firestore:rules --project revix-bc8c4`. Sin las reglas nuevas, eliminar definitivamente falla; con ellas, una app sin actualizar tampoco puede.
- `scripts/import-inventario.mjs` (ya ejecutado) no escribe historial.
- **Falta (lo hace el usuario):** desplegar reglas y functions (`firebase deploy --only firestore:rules,functions --project revix-bc8c4`). Una app sin actualizar no puede escribir extintores con las reglas nuevas.

## Plantillas oficiales y firmas (rama `plantilla-oficial`)
El PDF reproduce el formato MSER 5.0-12-006 v04 de la Aerocivil, que **no se puede modificar** (estructura, textos, columnas, cargos, orden). No tiene campo para aeropuerto ni código OACI: no se imprimen; el código solo nombra el archivo (`SKYP_Revision_extintores_AAAA-MM.pdf`).
- `formatTemplates/{id}`: `name`, `logoUrl`, `formCode`, `formVersion`, `formApprovalDate`, `signatureLabels`. La lee cualquier usuario activo; solo el superadmin escribe (Organizaciones → Plantillas oficiales). La app no borra plantillas.
- `organizations/{orgId}`: `templateId` e `icaoCode` (solo superadmin), `stationLeader` (superadmin y admin). Con `templateId` mandan los datos de la plantilla; los propios de la organización quedan guardados sin usarse.
- `templateUsage/{templateId}.orgIds` (solo superadmin): quién usa cada plantilla, porque las reglas no pueden consultar. Cambiar `templateId` exige actualizarlo en el mismo batch (`trackTemplateUse`), y una plantilla en uso no se puede borrar. Si se edita `templateId` a mano en la consola, actualizarlo también.
- Logos: rutas con marca de tiempo (`formatTemplates/{id}/logo-*`, `organizations/{orgId}/branding/logo-*`) que la app nunca sobrescribe ni borra, para que los informes emitidos conserven el suyo.
- Cada informe guarda `printed` (`src/utils/printed.js`): formato, logo, organización, OACI, sede y firmantes. Su PDF sale de ahí (`reportBranding` en `src/lib/templates.js`). Los informes anteriores usan el encabezado vigente y solo llevan el nombre del inspector.
- Firmantes: el segundo inspector y el Oficial de Servicio se eligen en el resumen (opcionales) y van en los borradores. La lista sale de la callable `listOrgSigners` (solo uid y nombre; un inspector no puede leer perfiles) y se guarda en el dispositivo; sin ella queda "Otro: escribir nombre". El Líder sale de `stationLeader`. Muestras: `docs/formatos/muestras/`.

### Configurar Aerocivil y vincular El Alcaraván (lo hace el usuario, después de desplegar)
1. Superadmin → Cuenta → Organizaciones → abrir El Alcaraván → comprobar logo, clave `MSER 5.0-12-006`, versión `04`, fecha `29/11/2022` y cargos.
2. Allí mismo, "Crear plantilla a partir de esta organización" (con conexión).
3. En la pantalla que se abre, cambiar el nombre a "Aerocivil, MSER 5.0-12-006 v04" → Guardar plantilla.
4. Volver a organizaciones → El Alcaraván → Plantilla oficial: la creada · Código OACI `SKYP` · nombre oficial · Líder de Estación → Guardar organización.
5. Comprobar con un admin que el encabezado aparece en solo lectura, y generar un informe de prueba.

## Escritura de los datos (rama `normalizar-escritura`)
`src/utils/normalize.js` (sin imports: se copia a `functions/shared/`) define cómo se escribe cada dato. Se normaliza **al guardar**; un campo o formulario nuevo debe usarlo, y poner en el input `typed.*` (`components/ui/fields.js`).

| Tipo | Función | Campos | Regla | Teclado (`typed`) |
|---|---|---|---|---|
| Nombre de persona | `titleName` | nombre de usuario, Líder de Estación, segundo inspector y oficial escritos a mano | sin espacios sobrantes; mayúscula inicial por palabra; de, del, la, las, los, y, e en minúscula salvo al inicio | `person` |
| Código | `code` | placa, serial, código OACI | sin espacios sobrantes; todo en mayúsculas | `code` |
| NIT | `nit` | NIT | sin espacios; en mayúsculas | `code` |
| Correo | `email` | correos | sin espacios; en minúsculas | `email` |
| Texto libre | `freeText` | ubicación exacta, novedad, dirección de sede | sin espacios sobrantes (conserva saltos de línea); primera letra en mayúscula y el resto tal cual | `text` |
| Nombre de lugar o empresa | `properName` | organización, sede, zona (también la del extintor) | igual que texto libre | `text` |

- Comparar y buscar con `matchKey`: ignora mayúsculas, tildes, espacios y guiones ("y-01" = "Y 01"). La usan el serial repetido (registrar y editar extintor), las zonas repetidas y la búsqueda de Inventario y de Usuarios.
- No se normalizan: textos del formato oficial y plantillas, checklist, informes emitidos, ciudad ni tipo personalizado.
- **Datos existentes:** callable `normalizeOrgData` (`functions/normalizeData.js`, solo superadmin; Organizaciones → "Normalizar datos"). Simula por defecto; aplicar pide NORMALIZAR. Toca `users.name`, `organizations` (stationLeader, icaoCode, nit; no el nombre), sedes (nombre, dirección, zonas) y extintores (placa, serial, zona, ubicación). Nunca `reports` ni `formatTemplates`. Un serial o placa que quedaría repetido en la organización, o unas zonas repetidas, se reportan como conflicto y no se aplican.

## Catálogo técnico de extintores (rama `catalogo-tecnico`)
`src/utils/catalog.js` (se copia a `functions/shared/`) es la **única** fuente de agentes, unidades, capacidades sugeridas, intervalo hidrostático y homologación. Lo usan formulario, ficha, inventario, plantilla de Excel, importación, PDF y vencimientos.
- Cada valor tiene cuatro textos: `code` (lo que se guarda; **nunca cambia**), `label` (app), `pdf` (informe) y `excel` (plantilla).
- **Se guarda `code`** (el intervalo: el número de años o `'no_aplica'`). Un valor nuevo se agrega **solo en el catálogo**; no escribir listas de tipos, unidades u homologación en otro lado.
- **Leer siempre con `findAgent` / `findUnit` / `findHomologation`** (o `agentLabel`, etc.): aceptan códigos y los textos viejos. Informes, borradores y datos sin convertir los siguen teniendo. No comparar `type` con textos.
- "Otro" con texto libre guarda el texto (sin texto, `otro`).
- **PDF:** el formato marca el agente con una "X" (`column`), no imprime su `pdf`. AFFF marca OTRO y Halotron SOLKAFLAM. Los informes sin `printed.rev` (anteriores) se marcan solo por texto, con AFFF en SOLKAFLAM: **no cambiar esa rama**, los informes emitidos no cambian. Homologación: `vencida` imprime "VENCIDO" y `sin_holograma` deja la celda en blanco, como antes.
- **Intervalo:** sugerido por familia (`hydro`); la familia PQS obliga a elegir (formulario, ficha e importación). `no_aplica` no genera vencimientos. Los extintores guardados sin intervalo se calculan como antes (`fallbackHydroYears`).
- Las capacidades y unidades por agente son sugerencias; nunca obligan.
- **Número de capacidad** (formato colombiano): se interpreta solo con `parseCapacity` (`src/utils/capacityRules.js`; formulario, ficha, lectura del Excel y function). En **g** es entero y el punto o espacio son miles ("2.500" = 2500; "2,5" es error). En lb, kg, L y gal, coma o punto son decimales. Se guarda con punto y sin miles; las sugerencias van sin separador (2500). El campo es de texto (`inputMode="decimal"`), no `type="number"`.
- **Datos existentes:** callable `migrateCatalog` (`functions/migrateCatalog.js`, solo superadmin; Organizaciones → "Actualizar catálogo"). Simula por defecto; aplicar pide ACTUALIZAR. Solo toca `extinguishers`; lo que no reconoce se reporta y no cambia.
- **Falta (lo hace el usuario):** desplegar `migrateCatalog`, `importExtinguishers` y `checkExtinguisherExpiry` (después de unir la rama a `main`), esperar a que los celulares actualicen la app (una versión vieja muestra los códigos tal cual) y después "Actualizar catálogo".

## Informes y avisos
- Informes filtra por mes (`?mes=AAAA-MM`, según `report.date`, que ya es un día en hora de Colombia). "Ver informes del mes →" de Hoy abre ese mes.
- Registro y ficha muestran los avisos de `capacityWarnings` (los mismos de la importación), sin bloquear.
- Favicon (SVG, 16 y 32px): monograma "X"; los íconos grandes no cambian (`docs/design/grafito/make_icons.py`).

## Dónde están las acciones
- **Hoy** (igual para admin e inspector; el superadmin sin modo soporte ve el selector de organización y en soporte no inspecciona):
  De arriba hacia abajo, en columna flexible:
  - Encabezado: organización y, debajo, OACI · nombre · rol.
  - Tarjeta del mes: "Inspección de {mes}" y días que faltan (`src/utils/month.js`); "X / Y" (activos de la sede con informe este mes; con varias sedes, selector) y barra de 8px. Sin botón.
  - "Continuar inspección": solo con una inspección sin terminar; la copia del dispositivo o, si no hay, `drafts/{uid}`. Navega a `/inspect` con `state.resume`, que la retoma con las mismas funciones de `InspectSession` y sigue en el escáner (con varias sedes y sede desconocida, se queda en el inicio para elegirla).
  - "Estado del inventario": tres filas de ancho completo (Vencidos, Por vencer, Al día, de todas las sedes) con la definición de las pestañas (`src/utils/inventoryTabs.js`); borde de 1px del color de estado, ícono, nombre, cifra y flecha; abren `/extinguishers?filter=`.
  - "Nueva inspección": `sticky` sobre la BottomNav (`above-nav` + `pb-navbar`), al final de la página; el espacio sobrante queda entre las filas y el botón. No aparece sin extintores ni en soporte. El contenedor lleva `data-bottom-action`, que define `--bottom-action` para que los avisos flotantes (`SyncStatus`, `UpdatePrompt`) suban y no lo tapen.
  - La notificación del navegador de vencimientos sale de `src/lib/expiryNotification.js`.
- **Inventario:** "Registrar extintor" en la barra superior (admin e inspector, nunca en modo soporte). "Etiquetas QR (PDF)" (solo admin) sigue sobre la lista. "Eliminados" (solo admin).
- **Cuenta → Administración:** "Usuarios" y "Organización y sedes" (admin) u "Organizaciones" (superadmin; en modo soporte sin "Usuarios"). El inspector no ve el bloque.

## Organizaciones: desactivar y eliminar (solo superadmin)
Lógica en `functions/organizations.js`; pantalla en Organizaciones (`components/OrgActions.jsx`). El estado ya no se cambia en `OrgEditor`: escribir `active` a mano no deshabilita cuentas.
- **`setOrganizationActive({orgId, active})`:** desactivar pone `active:false`, `deactivatedAt`, `deactivatedBy`, deshabilita en Auth a sus admin e inspectores (`setDisabled` de `users.js`) y revoca sus tokens; no borra nada. A quien deshabilita lo marca con `users.disabledByOrg`; reactivar habilita solo a esos (una desactivación o activación individual quita la marca). El estado de la organización cambia al final: si falla a mitad, el mismo botón reintenta.
- **Ingreso:** con `auth/user-disabled`, `Login` pregunta a `loginBlockReason` (callable sin sesión; solo responde `'org'` o `null`) para mostrar "Tu organización está desactivada…".
- **`deleteOrganization({orgId, mode, confirmName})`:** `summary` (por defecto) solo cuenta. `confirm` exige el nombre exacto y **0 informes** (con informes solo se desactiva). Marca `status:'deleting'`, `active:false` y `deletionId`; borra cuentas y perfiles (nunca superadmin), Storage `organizations/{orgId}/`, las subcolecciones (`recursiveDelete`) y por último el documento. Repetirla termina lo pendiente (la lista muestra "Eliminación pendiente"). No borra `formatTemplates`; sí saca la organización de `templateUsage`. No ve informes que sigan sin sincronizar en un celular.
- **Protegidas:** la organización que tenga un superadmin (la de la plataforma) y la de quien ejecuta: ni desactivar ni eliminar.
- **`platformAudit/{id}`:** `action` (`deleteOrganization`, `deactivateOrganization`, `reactivateOrganization`), `orgId`, `orgName`, `counts`, `by`, `byName`, `at` (y `completedAt` al terminar de eliminar). Solo la escriben las functions y solo la lee el superadmin.
- En modo soporte, el destino "Organizaciones" dice "Volver a Organizaciones"; la propia pantalla sale del modo al abrirse.
- **Falta (lo hace el usuario):** `firebase deploy --only functions,firestore:rules --project revix-bc8c4`.

## Sedes: eliminar
"Eliminar sede" (tarjeta de la sede; admin de la organización y superadmin) solo procede con 0 extintores (**también cuentan los eliminados recuperables**) y 0 informes con ese `siteId`. Nunca se elimina la sede principal (id `principal`, la que se crea con la organización), la única sede ni la última activa. Si tiene datos ofrece "Desactivar sede". **Las comprobaciones se hacen en el cliente** (`SitesManager`, con `getCountFromServer`, que exige conexión): las reglas de Firestore no pueden contar documentos y permiten `delete` de `sites` a quien pueda escribirlas (`canAdminWrite`). Quien use el SDK por fuera de la app puede borrar una sede con datos.

## Acciones destructivas
Todas pasan por `ConfirmSheet` (`src/components/ui/ConfirmSheet.jsx`); una acción nueva que borre o no se pueda deshacer también. Las hojas de confirmación no reciben `onClose` en `Sheet`: solo se cierran con sus botones. `requireText` = confirmación reforzada. Pruebas: `src/pages/destructivas.test.jsx` y `src/components/SitesManager.test.jsx`.

| Acción | Nivel | Hay que escribir |
|---|---|---|
| Eliminar usuario | reforzada | ELIMINAR |
| Eliminar extintor (recuperable) | normal (motivo opcional) | |
| Eliminar extintor definitivamente | reforzada | la placa (o el serial) |
| Eliminar sede | reforzada | el nombre de la sede |
| Deshacer una importación | reforzada | DESHACER |
| Importar inventario | normal | |
| Descartar la inspección sin terminar del dispositivo | reforzada | DESCARTAR |
| Descartar la sesión guardada | reforzada | DESCARTAR |
| Pausar encima de otra sesión guardada | reforzada | DESCARTAR |
| Retomar la sesión guardada encima de lo ya revisado | reforzada | DESCARTAR |
| Desactivar usuario · cambiar su rol · trasladarlo | normal | |
| Desactivar sede · quitar una zona | normal | |
| Desactivar o reactivar organización · reemplazar su logo | normal | |
| Eliminar organización (superadmin, solo sin informes) | reforzada | el nombre de la organización |
| Reemplazar la foto de un extintor · quitar la foto de evidencia | normal | |
| "Marcar todo como OK" cuando hay alguna Falla | normal | |
| Normalizar datos existentes (superadmin) | reforzada | NORMALIZAR |
| Actualizar catálogo (superadmin) | reforzada | ACTUALIZAR |
| Emitir el informe (no se puede editar después) | normal (botón oscuro, no rojo) | |
| Cerrar sesión | normal (no borra nada) | |

No existen en la app: eliminar informe ni quitar el logo (solo reemplazarlo). Activar usuario o sede va directo. "Corregir último" conserva la foto. Al emitir el informe, la sesión guardada solo se borra si el informe incluye todos sus extintores.

## Recuperar contraseña
En `src/pages/Login.jsx`. La respuesta es la misma exista o no el correo (protección de enumeración): no distinguirlos. Probada el 26/12/2026 (correo recibido, enlace y nueva contraseña funcionando). Detalle en [`docs/AUTH.md`](docs/AUTH.md).
- Firebase tiene bloqueada la edición de plantillas de correo en este proyecto ("Por el momento, no se pueden actualizar las plantillas"). Queda la estándar en español (Latinoamérica), con remitente `noreply@revix-bc8c4.firebaseapp.com`. `%APP_NAME%` toma el "Nombre público" del proyecto (Configuración del proyecto → General).
- A futuro, para remitente y texto propios: SMTP personalizado (Authentication → Plantillas → Configuración del SMTP) con un servicio como Resend y un dominio propio de REVIX, o pedir el desbloqueo al soporte de Firebase.
- **Hecho en consola (26/12/2026):** política de contraseñas en "Exigir", mínimo 10, sin forzar la actualización al iniciar sesión; el correo de recuperación llega con el nombre REVIX.

## Convenciones de interfaz (correcciones de pruebas reales, 2026-12-26)
- Sin `alert()` ni `confirm()` (lo vigila `src/test/no-dialogs.test.js`): error de campo con `FieldError` / `Field error=`, error de una acción con `ErrorNote` junto al botón, éxito con `toast()`.
- Nunca mostrar ids internos (extintor ni organización): usar placa (o serial), zona y `orgName` (queda `''` mientras carga, nunca el id). Nombres de PDF con `reportTitle()`.
- Contadores con `plural(n, singular, plural)` (`src/utils/plural.js`), que devuelve solo la palabra.
- El vencimiento `expiryDate` se llama "Próxima recarga (vence)" en el formulario, la ficha y su historial, y "Próx. recarga" en la columna del inventario. La causa del vencimiento bajo el estado y la inspección siguen diciendo "Recarga" (el campo no cambia; el PDF tampoco).
- Listas de extintores con `byPlaca` (orden natural por placa o serial).
- Los conteos por estado cuentan extintores (no vencimientos), cada uno en su peor estado.
- Etiquetas QR: un solo diseño en `src/utils/qrLabels.js` (individual y por lote desde Inventario, admin/superadmin y nunca en modo soporte; como el superadmin solo ve inventario en modo soporte, en la práctica es del admin). `scripts/import-inventario.mjs` conserva su diseño viejo (con id de organización).
- Contraseñas: mínimo 10 en toda la app y en `createOrgUser`, que reutiliza cuentas de Auth sin perfil en `users`.
- Pruebas de componentes: `src/test/dom.js` (jsdom) y `src/test/pdfQr.js` (decodifica los QR de un PDF).

## Producción
**Producción ya corre la versión multiempresa** (merge de `sena-ui` a `main`, commit `e373835`, 2026-12-26). Vercel despliega `main` en cada push.

La rama `ajustes-admin` (ubicación de las acciones, eliminar sede vacía y confirmación en acciones destructivas) se probó en `revix-pruebas` y quedó unida a `main` el 28/12/2026 (merge `8b76b68`); no requiere desplegar reglas ni functions.

### Pasos pendientes (los hace el usuario, en este orden; Claude no ejecuta `firebase deploy`)
1. ~~Desplegar las reglas: `firebase deploy --only firestore:rules,storage --project revix-bc8c4`.~~ **Desplegadas (26/12/2026).** Cierran `airports/` y las rutas antiguas de Storage, obligan `inspectorUid` en los informes y prohíben crear/eliminar usuarios desde el navegador.
2. ~~Desactivar el registro público en Authentication (Console → Authentication → Settings → User actions).~~ **Hecho (26/12/2026)**, igual que la eliminación de cuentas por el usuario.
3. ~~Borrar la copia antigua de `airports/EYP` y la carpeta `inspections/` de Storage.~~ **Borradas.**
4. ~~Desplegar functions (texto de la notificación push, "extintor vencido"): `firebase deploy --only functions --project revix-bc8c4`.~~ **Desplegadas (26/12/2026).**

### Pendiente tras unir plantilla oficial y normalizar escritura (28/12/2026)
- [ ] Probar el PDF con una inspección real.
- [ ] Aplicar "Normalizar datos" en producción (superadmin → Cuenta → Organizaciones).

## Importar inventario desde Excel
**Unido a `main` el 29/12/2026. Requiere que el usuario despliegue `importExtinguishers`, `undoImport` y las reglas de Firestore**; hasta entonces la pantalla no funciona en producción.
`/extinguishers/import` (botón "Importar" en Inventario): admin de la organización y superadmin. **El superadmin importa en modo soporte**: es la única escritura permitida allí (puesta en marcha de aeropuertos). El inspector no entra.
- **Solo crea extintores nuevos.** Nunca actualiza ni borra los existentes; no toca `reports`, `formatTemplates`, `drafts` ni `users`. No crea sedes; las zonas nuevas sí se agregan a la sede.
- **Plantilla:** versión `REVIX-INV-3` (celda A1 de la hoja muy oculta `_revix`; `src/lib/inventoryExcel.js`). Al cambiar columnas o listas, subir la versión. Límites: `.xlsx`, 2 MB, 1.000 filas; las fórmulas se ignoran; la fila `EJEMPLO-BORRAR` se salta.
- **Function `importExtinguishers`** (`functions/importInventory.js`): la única validación. Simula por defecto; `mode: 'confirm'` revalida y escribe en lotes de 500, con ids `{importId}_{n}`. Obligatorios como en el formulario: sede, zona, ubicación exacta, serial, tipo y capacidad. Serial y placa sin repetir (`matchKey`).
- **Fechas (bloquean la fila, "hoy" en `APP_TIMEZONE`):** "Última recarga" y "Último test hidrostático" no pueden ser posteriores a hoy; "Próxima recarga (vence)" (`expiryDate`) debe ser posterior a "Última recarga" si están ambas. El formulario manual no valida fechas.
- **Avisos (no bloquean; sección "Revisa antes de importar"):** unidad poco común (CO2, PQS o Clase D en L/gal; agua o espuma en lb/kg/g) y capacidad mayor que 350 lb, 160 kg, 160000 g, 200 L o 50 gal. Rangos en un solo lugar: `src/utils/capacityRules.js` (se copia a `functions/shared/`). Unidades: las del catálogo (lb, kg, g, L, gal); vacía, kg. Capacidad 0 o menor es error.
- **Listas:** salen del catálogo (textos `excel`); la de Capacidad depende del tipo de la fila y solo advierte. Intervalo vacío: el sugerido; obligatorio en PQS y Purple-K.
- **Sin conexión:** ni la pantalla ni `exceljs` van en el precache (`globIgnores` en `vite.config.js`); `components/OnlineImport.jsx` muestra "Importar requiere conexión a internet".
- **Un campo nuevo en `ExtinguisherForm`** se agrega también en la plantilla, en `validateRow` y en `src/test/extinguisherSchema.js`.
- **Registro** `organizations/{orgId}/imports/{importId}`: lo leen admin y superadmin; solo escriben las functions.
- **`undoImport`:** 72 horas; no borra nada si algún extintor aparece en un informe (también como omitido) o en un borrador del servidor. No ve inspecciones que sigan solo en un celular. Borra también los cambios hechos después a esos extintores; sus fotos quedan en Storage. Confirmación reforzada: DESHACER.
- `exceljs` (MIT) se carga solo en esta pantalla. Excepción a la regla de 500 KB: es un solo archivo de ~930 KB (no se puede dividir). `npm audit` lo marca por `unzipper` (no entra en el build del navegador) y `uuid` (sí entra, pero solo se usa `v4`; el aviso es de `v3`/`v5`/`v6`); no importarlo en las functions.

## Carga diferida y tamaño del paquete
- **Pantalla nueva:** en `App.jsx` con `lazy(() => import(...))`; solo Hoy e ingreso van en la primera carga. Mientras llega se ve `components/Skeletons.jsx`.
- **Librería pesada nueva** (PDF, escáner, gráficas…): `await import()` al usarla, o importada solo desde una pantalla perezosa. Nunca desde `App`, `Dashboard`, `Login`, contextos o componentes compartidos.
- Ningún fragmento del build pasa de 500 KB; Firebase se reparte en `vite.config.js` (`codeSplitting`). Todos los `.js` deben quedar en el precache del service worker, salvo los de importar inventario (`exceljs` y `ImportInventory`), que exigen conexión.

## Reglas de Storage: nada de leer null
`firestore.get()` de un documento que no existe devuelve `null`. Comprobar `!= null` antes de leer `.data` (como `userProfile` y `orgIsActive` en `storage.rules`) y leer campos con `.get('campo', valor)`; el caso sin documento debe negar. `request.auth` y `resource` se comprueban igual antes de leer sus campos.

## Sin conexión
- **Las lecturas no dependen unas de otras:** nada de `Promise.all` con lecturas; cada una con su `catch`. `getDoc` falla sin conexión si el documento no está en caché (un borrador ausente cuenta como inexistente).
- **Siempre hay un mensaje claro:** `getDocs` sin caché no falla, devuelve vacío; usar `notDownloaded(snap)` (`src/lib/offlineCache.js`) antes de decir que no hay datos, y nunca mostrar 0/0 ni una carga sin fin.
- **Listas que se ven al instante** (Inventario, Informes, Hoy, ficha, organización y sedes; el perfil, con `onSnapshot` en `AuthContext`): con `useLive` (`src/lib/liveQuery.js`), no `getDocs`, que con conexión espera al servidor. La suscripción vive hasta que cambia la sesión (`keep:false` la suelta al salir de la pantalla). **Un formulario no debe mezclar la caché con lo que llegue después:** la ficha congela lo abierto mientras se edita y "Mi organización" espera al servidor si hay conexión. Hoy no cuenta el mes hasta tener las sedes. Sin datos aún, esqueleto (`Loading` de `components/Skeletons.jsx`), nunca 0.
- La inspección sin terminar se lee con `loadPending` (`src/lib/pendingInspection.js`), no con `loadInspection`: descarta la que ya salió como informe en cola. Las confirmaciones del servidor borran la copia solo con `clearInspectionIf`.
- Plantilla y logo oficiales se descargan al cargar la organización (`AuthContext`). Sin el logo guardado no se genera el PDF sin conexión (`pdfBranding`).

## Diseño
Producción usa el diseño "Grafito neutro" (fusionado a `main` en `160062b`, 2026-12-26). [`docs/design/DESIGN.md`](docs/design/DESIGN.md) describe el sistema vigente; cobertura y antes/después en `docs/design/COBERTURA.md` y `docs/design/grafito/comparacion.html`. Además de las convenciones de arriba: solo colores de `tokens.css`, sin `uppercase` ni pesos mayores de 600.

**Regla: los cambios visuales se hacen solo por tokens (`tokens.css`) y componentes compartidos**, sin estilos sueltos por pantalla. Prohibido: degradados, brillos, vidrio o blur, sombras de color o grandes y difusas, neumorfismo, rebotes.
- **Elevación, 2 niveles:** `shadow-card` (tarjetas y listas) y `shadow-sheet` (solo hojas y confirmaciones). `shadow-button` es el relieve del primario.
- **Radios:** 12px tarjetas (`rounded-xl`), 10px botones, alertas y campos (`rounded-md`), 4px casillas. Borde de tarjeta `card` #E6E8EB; los campos siguen con `border` #888E97.
- **Estados (borde / fondo / texto / cifra):** peligro #E07B7B/#FDF3F2/#8A1C12/#B42318 · aviso #EBAE62/#FEF7EC/#7A4405/#A15C07 · correcto #7CC49A/#F0F8F3/#145A32/#1E7A45.
- **Movimiento:** `--dur-fast|base|slow` (150/250/450ms), siempre con propósito y apagado con `prefers-reduced-motion`; la lista de efectos está en DESIGN.md. Vibración solo con `vibrate` de `src/lib/motion.js`.
- **Utilidades:** `card`, `list-card`, `alert-danger|warn|ok`, `btn-primary`, `pressable`.

## Dos distribuciones (celular y escritorio)
El corte es **1024px** (`lg:` de Tailwind). **Toda pantalla nueva debe definir su versión de escritorio.**
- **Menos de 1024px:** una columna de `--app-width` (640px, en `tokens.css`) centrada, con `BottomNav`.
- **1024px o más:** menú lateral fijo de 240px (`components/ui/SideNav.jsx`; destinos y roles en `navItems.js`, compartidos con la barra inferior y con Cuenta) y contenido de hasta 1200px, centrado en el espacio restante, con 32px de margen (envoltorio en `App.jsx`). Sin barra inferior. Hojas y confirmaciones: diálogo centrado de 480px (`Sheet`). Listas como filas con columnas y encabezado; formularios en 2 columnas, con los campos largos a todo el ancho (`lg:col-span-2`); botones de bloque hasta 480px.
- La distribución de escritorio la activa la presencia del menú (`:root:has([data-side-nav])`). **El ingreso y la inspección (`/inspect`) no tienen menú y siguen en 640px centrados.**
- Los cambios de escritorio van con `lg:` (o en el `@media` de `tokens.css`), sin tocar lo que se ve por debajo. `useDesktop` solo cuando las clases no bastan.
- **Todo elemento `fixed`** (barras, avisos, hojas) debe llevar `app-width` (o `app-width-inset` si va con `inset-x-2`): no hereda el ancho de `#root` ni el margen del menú. El velo de las hojas sí cubre toda la pantalla.

## Fechas: siempre en hora de Colombia
**Toda fecha de día o de mes se deriva con `APP_TIMEZONE` (`America/Bogota`), nunca en UTC ni en la hora del dispositivo o del servidor.** Usar `src/utils/dates.js` (`todayKey`, `dateKey`, `monthKey`, `formatDate`, `timeLabel`, `addYears`); se copia a `functions/shared/`, así que no lleva imports.
- No usar `toISOString().split('T')[0]`, `getDate()`, `getMonth()` ni `getFullYear()` para saber qué día o mes es.
- Un `'YYYY-MM-DD'` guardado es un día de calendario: no se convierte de zona. Los días hasta un vencimiento son días de calendario (`daysUntil`: 0 = vence hoy, todavía no vencido), igual en la app y en `checkExtinguisherExpiry`.
- `createdAt`, `savedAt` y demás marcas absolutas no cambian.
- Los informes y borradores creados antes de esta regla después de las 7 p. m. guardan el día siguiente; no se corrigen (los informes son inmutables).

## Comandos
`npm run build` · `npm run lint` · `npm test` (unitarias) · `npm run test:rules` (emuladores, requiere Java 21) · `npm run dev:emu`.

**Para probar en local se usan siempre los emuladores (`npm run emu` y `npm run dev:emu`); nunca el Firebase de producción.** `npm run dev` a secas apunta a producción.

## Carga de inventario desde JSON
`scripts/import-inventario.mjs` reemplaza el inventario de `organizations/EYP` (Aeropuerto El Alcaraván) con 104 extintores de un JSON, ajusta las zonas de la sede y genera `QR_Alcaravan.pdf` junto al JSON. **Ya se ejecutó en producción**; si hay extintores importados, aborta.
```bash
# cuenta de servicio y JSON fuera del repo; el JSON nunca se sube a git
export FIREBASE_SERVICE_ACCOUNT="C:/ruta/revix-sa.json"
node scripts/import-inventario.mjs "D:/Descargas/extintores.json"          # simulación
node scripts/import-inventario.mjs "D:/Descargas/extintores.json" --apply  # BORRA informes, borradores, extintores y fotos de la org
```
