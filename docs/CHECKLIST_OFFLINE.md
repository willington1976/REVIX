# Checklist de prueba manual offline (celular)

Prueba con la app **instalada como PWA** (o abierta en Chrome/Safari) y una cuenta **admin** y otra **inspector** de una organización de prueba.
Modo avión = apagar Wi-Fi y datos. Entre pasos, comprueba el indicador **EN LÍNEA / SIN CONEXIÓN** del pie de página.

## 0. Preparación (CON conexión)
- [ ] Inicia sesión como **inspector**. Abre **Inventario** y espera a que cargue la lista (esto llena la caché local).
- [ ] Abre **Nueva Inspección** y comprueba que muestra "A inspeccionar: N". Vuelve atrás.
- [ ] Inicia sesión una vez como **admin** y abre un extintor y **Informes** (para que queden en caché).
- [ ] Cierra la app por completo y vuelve a abrirla (para comprobar que arranca con la caché).

## 1. Abrir la app sin conexión
- [ ] Activa **modo avión** y abre la app desde el icono.
- [ ] Carga la pantalla de inicio sin errores; el pie dice **SIN CONEXIÓN** y aparece el aviso "Sin conexión — trabajando en modo local".
- [ ] **Inventario** muestra la lista (desde caché).

## 2. Inspección sin conexión (inspector, modo avión)
- [ ] **Nueva Inspección → Iniciar**: la cámara abre y escanea un QR (formato `REVIX:` y también uno antiguo `ARFF:`).
- [ ] Marca los 9 ítems de un extintor y **toma una foto**. La vista previa aparece rápido (la foto se comprime).
- [ ] Guarda el extintor y escanea **otro más** con una novedad (texto obligatorio).
- [ ] **Pausar y guardar**: sale el mensaje "Guardado — se sincronizará al recuperar conexión" y vuelve al inicio sin quedarse cargando.
- [ ] Entra de nuevo a **Nueva Inspección → Retomar sesión guardada** y comprueba que recupera los extintores ya revisados.
- [ ] **Finalizar inspección** (con extintores pendientes: confirma "Finalizar igual").
  - [ ] No se queda "Guardando…" más de 1–2 segundos.
  - [ ] Aparece el aviso "Informe guardado — las fotos se subirán al recuperar conexión".
  - [ ] Se genera/descarga el **PDF** (con el logo REVIX si nunca se cargó el de la organización, o el logo guardado si ya se había descargado).
  - [ ] Va a **Informes** y el informe nuevo aparece en la lista.
- [ ] Aparece la franja amarilla **"N fotos pendientes por subir"** (N = fotos tomadas).

## 3. Registrar y editar extintores sin conexión (admin, modo avión)
- [ ] **Registrar Extintor**: llena el formulario y guarda → aparece el QR de inmediato y el aviso de guardado offline.
- [ ] Abre el detalle de un extintor → **Editar datos → Guardar cambios**: muestra el aviso offline y vuelve a la vista de datos.
- [ ] Pestaña **Fotos → Foto 1**: toma una foto. Se ve la copia local y el aviso "Foto guardada — se subirá al recuperar conexión". Sube a **"fotos pendientes"**.
- [ ] Sube una foto muy grande (>5 MB de origen, p. ej. de la cámara a máxima resolución): se comprime y se acepta.

## 4. Volver la conexión
- [ ] Desactiva el modo avión **sin cerrar la app**.
- [ ] En unos segundos el contador **"N fotos pendientes por subir"** baja a 0 y la franja desaparece.
- [ ] Como admin, abre el extintor: la **foto** ahora se ve desde el servidor (recarga la página para comprobarlo).
- [ ] Revisa en otro dispositivo (o recargando) que el **informe**, el **extintor nuevo** y las **ediciones** aparecen en el servidor.
- [ ] Sin cerrar la app, repite el paso 2 con conexión: el informe se guarda sin avisos de "sin conexión".

## 5. Cerrar la app con fotos pendientes
- [ ] En modo avión, haz una inspección con foto y **cierra la app por completo** (sin volver a tener conexión).
- [ ] Activa la conexión y **abre la app**: las fotos pendientes se suben solas al abrir.

## 6. Fallos de subida (opcional, requiere ayuda del desarrollador)
- [ ] Con una foto pendiente, cambia temporalmente las reglas de Storage para denegar la escritura (emulador o proyecto de prueba). Tras 3 intentos con conexión debe aparecer **"Error al subir foto (…)"** en rojo con botón **Reintentar**.
- [ ] Restaura las reglas, pulsa **Reintentar** y comprueba que la foto sube y el aviso desaparece.
- [ ] El **informe** de esa inspección sigue en **Informes** durante todo el proceso.

## 7. Cambio de cuenta
- [ ] Con fotos pendientes de un inspector, cierra sesión e inicia con **otro usuario**: el contador no cuenta las fotos del primero (se suben cuando ese usuario vuelva a entrar).

## Qué anotar si algo falla
Modelo de celular, navegador, paso exacto, y captura de la consola remota (`chrome://inspect`) si es posible.
