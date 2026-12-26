# Cobertura del rediseño "Grafito neutro" (rama `ui-grafito`)

Cada elemento está refinado. Entre corchetes, el nombre de la captura en `grafito/{before,after}/` (390 y 360 px).
"Sin captura" = refinado en el código, pero no se fotografió (no se revisó visualmente).

## Sistema y errores
- [x] Login [login] y login con error [login-error]
- [x] Splash [splash]
- [x] Error global, ErrorBoundary [error-global]
- [x] Error de carga del perfil, con Reintentar [error-carga]
- [x] 404 [404]
- [x] Carga con tiempo límite y Reintentar [carga-reintentar]
- [x] Aviso de versión nueva y toast [aviso-version-nueva]
- [x] Sin conexión [hoy-sin-conexion]; barra "Sin conexión" de las pantallas internas: sin captura
- [x] Fotos pendientes por subir [fotos-pendientes]; fila de foto con error: sin captura
- [x] Navegación inferior, encabezados, hojas y diálogos (en las capturas de cada pantalla)

## Hoy
- [x] Alerta cerrada [hoy-alerta-cerrada] y abierta [hoy-alerta-abierta]; resumen con más de 5 por estado: sin captura
- [x] Sin inspecciones este mes [hoy-sin-inspecciones]
- [x] Superadmin [hoy-superadmin] e inspector [hoy-inspector]
- [x] Modo soporte [modo-soporte, modo-soporte-ficha]

## Inventario y extintores
- [x] Filtros Todos, Al día, Por vencer, Vencidos [inventario-*], con el botón de etiquetas QR
- [x] Búsqueda vacía [inventario-busqueda-vacia] y sin extintores [inventario-sin-extintores]
- [x] Vista de inspector [inventario-inspector]
- [x] Ficha: Datos, QR, Fotos, Historial [ficha-datos, ficha-qr, ficha-fotos, ficha-historial]
- [x] Ficha en edición [ficha-edicion], confirmación de eliminar [ficha-eliminar], no encontrada [ficha-no-encontrada]
- [x] Nuevo extintor [nuevo-extintor], con errores [nuevo-extintor-errores] y registrado [extintor-registrado]
- [x] Selector de sede con varias sedes: sin captura

## Inspección
- [x] Inicio [inspeccion-inicio]
- [x] Retomar o descartar [inspeccion-retomar-descartar] y sesión guardada [inspeccion-sesion-guardada]
- [x] Escáner [escaner] y sin cámara [escaner-sin-camara]; avisos de QR inválido o repetido: sin captura
- [x] Checklist [checklist, checklist-compacto, checklist-novedad-error]
- [x] Foto de evidencia [checklist-foto]
- [x] Aviso de omitidos [finalizar-aviso] y resumen [resumen]; "Generando PDF…": sin captura
- [x] Guardado pendiente de sincronizar [guardado-pendiente]
- [x] Firma: la app no tiene pantalla de firma (las firmas solo están en el PDF, que no se toca)
- [x] Sello: el componente `InspectorSeal` quedó refinado, pero ninguna pantalla lo muestra (la confirmación es el resumen)

## Informes y cuenta
- [x] Informes [informes], vacío [informes-vacio], inspector [informes-inspector]
- [x] Mi cuenta [cuenta], error de contraseña [cuenta-error], cerrar sesión [cuenta-cerrar-sesion]

## Usuarios y organizaciones
- [x] Gestión de usuarios [usuarios]; usuario inactivo: sin captura
- [x] Menú ••• [usuarios-acciones, usuarios-acciones-superadmin] y confirmar eliminación [usuarios-eliminar]
- [x] Nuevo usuario [usuario-nuevo] y con errores [usuario-nuevo-errores]
- [x] Organizaciones [organizaciones], nueva [organizacion-nueva], editor con logo y cargos de firma [organizacion-editor]; organización inactiva: sin captura
- [x] Crear administrador [organizacion-crear-admin]
- [x] Organización y sedes del admin [organizacion-sedes] y sede con zonas [sede-zonas]
