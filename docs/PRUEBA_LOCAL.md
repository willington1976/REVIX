# Prueba local completa con emuladores (Windows / PowerShell)

Todo corre en tu PC contra **emuladores** de Firebase (proyecto ficticio `demo-revix`). No toca producción:
la app usa claves de relleno y los scripts abortan si no detectan el emulador.

## Requisitos
- Node 22 y **Java 21+** (`java -version`). Si falta: `winget install Microsoft.OpenJDK.21` y reabre la terminal.
- `npm ci` hecho en la carpeta del proyecto. La primera vez, Firebase descarga los emuladores (~100 MB).

## Cuentas de prueba (contraseña común, **no es real**: `Revix-test-2026`)
| Rol | Correo | Notas |
|---|---|---|
| superadmin | `superadmin@revix.test` | sin organización propia |
| admin | `admin@eyp.test` | aeropuerto El Yopal (EYP) |
| inspector | `inspector@eyp.test` | aeropuerto El Yopal (EYP) |

## Las 3 terminales

**Terminal 1 — emuladores** (déjala abierta)
```powershell
npm run emu
```
Interfaz para ver los datos: <http://127.0.0.1:4000> (Authentication, Firestore, Storage, Functions).
Al cerrarla con `Ctrl+C` guarda los datos en `.emu-data/` y los recupera en el próximo arranque.

**Terminal 2 — datos y migración** (en el orden en que lo harías en producción)
```powershell
npm run emu:seed                       # 1. datos del modelo VIEJO (airports/EYP, usuarios con airportCode)
npm run emu:migrate                    # 2. DRY-RUN de la migración real: solo imprime conteos y valores
npm run emu:migrate -- --apply         # 3. aplica la migración
npm run emu:verify                     # 4. comprueba organizations/EYP, sedes, zonas, siteId, orgId...
npm run emu:smoke                      # 5. inicia sesión con cada cuenta y prueba las reglas nuevas
npm run emu:alerts                     # 6. alerta diaria: qué notificaciones enviaría y a quién
```
`emu:seed` borra y vuelve a crear todo: úsalo para empezar de cero. Si quieres probar la app **antes** de
migrar (modelo viejo), no ejecutes el paso 3.

**Terminal 3 — la app**
```powershell
npm run dev:emu
```
Abre <http://localhost:5173>. La consola del navegador dice `[REVIX] Modo emuladores`.

> Si ves datos viejos tras volver a sembrar, borra los datos del sitio (DevTools → Application → Clear site data):
> la app guarda una caché local persistente en el navegador.
>
> La función programada no se dispara sola en el emulador (no hay emulador de pubsub): para probarla usa `npm run emu:alerts`,
> que ejecuta su lógica real. FCM tampoco existe en el emulador, por eso las notificaciones se simulan.

## Qué datos trae
`airports/EYP` con 6 extintores (PQS, CO2, Agua, Halotron, Clase D y uno "Otro" con tipo `Halón 1301` y zona libre `Bodega norte`),
con fechas vencidas, por vencer y vigentes; 2 informes (con `airportName`), 1 borrador y los 3 usuarios. Tras la migración quedan
`organizations/EYP` (sector Aeropuerto, formato MSER 5.0-12-006 v04, etiquetas de firma originales), `sites/principal` con las 9 zonas
de aeropuerto, los extintores e informes con `siteId`, el borrador y `orgId` en los usuarios.

---

## Checklist por rol (con la migración aplicada)

### Admin — `admin@eyp.test`
- [ ] **Inicio**: aparece el banner de alertas (vencidos / por vencer) y el menú trae "Organización y sedes".
- [ ] **Inventario**: 6 extintores. Los colores/estados coinciden con las fechas (EYP-002 VENCIDO; EYP-003 y EYP-001 por vencer; EYP-004 y EYP-006 advertencia; EYP-005 al día).
- [ ] Abrir **EYP-006**: el tipo aparece como "Otro" con `Halón 1301` precargado; editar y **guardar sin tocar el tipo** no lo cambia. Intervalo hidrostático = 5 años.
- [ ] Abrir **EYP-004 (Halotron)**: intervalo hidrostático 12 años.
- [ ] **Registrar extintor**: la zona ofrece las 9 zonas de la sede + "Otro". Cambiar el tipo a PQS precarga 12 años (editable). Se genera el QR.
- [ ] **Organización y sedes**: editar nombre/NIT/ciudad; NO hay selector de sector ni de estado. Subir un logo PNG/JPG (>1 MB debe rechazarse).
- [ ] **Sedes**: crear una segunda sede; agregar, renombrar y eliminar zonas; desactivar una sede (la última activa no se puede desactivar).
  Con 2 sedes aparece el selector de sede en el formulario, en el inventario y en informes.
- [ ] **Informes**: aparecen los 2 informes. Abrir el PDF de uno: **franja institucional** "Clave: MSER 5.0-12-006 · Versión: 04 · Fecha de aprobación: 29/11/2022",
  firmas **"Bombero Inspector / Oficial de Servicio / Lider de Estacion"** y título de columna "FIRMA BOMBERO QUE EFECTUO LA REVISION" (los informes viejos muestran NIT y sede como "--").
- [ ] Con el logo subido, el PDF nuevo lo muestra (el emulador de Storage permite descargarlo).
- [ ] **Usuarios**: solo ve a los de su organización; crear un inspector nuevo; no hay opción de superadmin.

### Inspector — `inspector@eyp.test`
- [ ] **Inicio**: solo Nueva Inspección, Mis Informes e Inventario (sin Registrar extintor ni Usuarios).
- [ ] **Nueva inspección**: "Retomar sesión guardada" aparece (el borrador migrado). Retómala o descártala.
- [ ] Escanear no es posible en PC sin cámara: para probar el flujo usa un móvil en la misma red (`vite --host`) o inspecciona desde el móvil con la URL de tu PC.
- [ ] Finalizar una inspección con **foto**: el informe se guarda, se genera el PDF y la foto aparece en Storage (<http://127.0.0.1:4000/storage>) bajo `organizations/EYP/inspections/`.
- [ ] **Intentar borrar**: el inspector no ve el detalle del extintor (ruta solo admin) y no hay botones de borrar. Probar la URL `/extinguishers/ext-pqs` → lo devuelve al inicio.
- [ ] `/sites` y `/users` → lo devuelven al inicio.

### Superadmin — `superadmin@revix.test`
- [ ] **Inicio**: no hay estadísticas; aparece "Modo soporte" y los accesos a Organizaciones y Usuarios.
- [ ] **Organizaciones**: aparece "El Yopal". Abrirla: ver sus sedes y editar sus datos (con selector de sector y estado).
- [ ] **Crear una empresa NO aeroportuaria**: Organizaciones → `+` → nombre "Colegio San José", NIT `900.123.456-7`, ciudad, sector **Colegio**, primera sede "Sede Norte". Debe aparecer en la lista.
- [ ] En esa organización: agregar una zona a la sede (se hace desde su admin; primero crea su admin en **Usuarios** → rol Admin → organización "Colegio San José").
- [ ] **Modo soporte**: Inicio → elegir "El Yopal" → Entrar. Banda fija "Modo soporte — El Yopal — solo lectura". Ocultos: Nueva Inspección, Registrar extintor, Usuarios, Editar y Eliminar en el detalle; `/inspect`, `/extinguishers/new`, `/users` redirigen. **Salir** vuelve a la vista de plataforma.

### PDF de una empresa nueva (sin franja institucional y con etiquetas neutras)
- [ ] Cierra sesión y entra con el admin que creaste para "Colegio San José" (primera vez: usa la contraseña temporal que definiste).
- [ ] Registra un extintor, haz una inspección (o crea el informe desde un móvil) y abre el PDF.
- [ ] El PDF **no** tiene la franja "Clave / Versión / Fecha de aprobación", muestra el logo REVIX (o el que subas), el encabezado "Organizacion: Colegio San José | NIT: 900.123.456-7 | Sede: Sede Norte"
  y las firmas **"Inspector / Responsable de la sede / Supervisor"** con el título "FIRMA DE QUIEN EFECTUO LA REVISION". No debe aparecer "Aeropuerto", "ARFF", "UAEAC" ni "Bombero".
- [ ] En **Organización y sedes** de esa empresa, rellena código/versión/fecha y las etiquetas de firma: el siguiente PDF las usa.

### Notificaciones (alertas)
- [ ] `npm run emu:alerts` muestra las alertas por organización y que **el superadmin no recibe** notificaciones.
- [ ] Desactiva "El Yopal" en Organizaciones (superadmin) y repite: aparece como "ignorada por inactiva". Reactívala después.
- [ ] Con la organización inactiva, entra como admin/inspector: puede **leer** pero no guardar nada (las reglas lo bloquean).

### Sin conexión (en el navegador)
- [ ] DevTools → Network → **Offline**. Con el admin: editar un extintor y guardar → aviso "Guardado — se sincronizará al recuperar conexión". Subir una foto → "N fotos pendientes por subir".
  Vuelve a **Online**: el contador baja a 0. (La checklist completa en celular está en `docs/CHECKLIST_OFFLINE.md`.)

## Si algo falla
- `FIRESTORE_EMULATOR_HOST no está definido`: ejecuta los scripts con `npm run emu:...`, no con `node` directo.
- `auth/user-not-found`: ejecutaste `emu:seed` con los emuladores apagados o no reiniciaste tras borrarlos. Repite el seed.
- Puertos ocupados (8080, 9099, 9199, 5001, 4000, 4400): cierra otras instancias del emulador.
