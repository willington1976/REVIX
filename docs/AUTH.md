# Recuperación de contraseña

El enlace "¿Olvidaste tu contraseña?" del ingreso usa `sendPasswordResetEmail` (idioma `es`). El correo abre la página de Firebase en `revix-bc8c4.firebaseapp.com`; al guardar la nueva contraseña, el usuario vuelve a REVIX e ingresa con ella.

La respuesta en pantalla es la misma exista o no el correo (protección de enumeración de correos): no cambiarla.

## Estado

Probada el 26/12/2026 en revix-pruebas: correo recibido, enlace y nueva contraseña funcionando.

## Plantilla del correo

Firebase tiene bloqueada la edición de plantillas de correo en este proyecto ("Por el momento, no se pueden actualizar las plantillas"). Queda la plantilla estándar en español (Latinoamérica), con remitente `noreply@revix-bc8c4.firebaseapp.com`.

`%APP_NAME%` toma el "Nombre público" del proyecto, que se ajusta en **Configuración del proyecto → General**. El correo de recuperación llega con el nombre REVIX (26/12/2026).

A futuro, para remitente y texto propios: SMTP personalizado (**Authentication → Plantillas → Configuración del SMTP**) con un servicio como Resend y un dominio propio de REVIX, o pedir el desbloqueo al soporte de Firebase.

## Mínimo de 10 caracteres

La página de Firebase **no** exige 10 caracteres por sí sola (acepta 6). Para exigirlo, paso de consola **hecho (26/12/2026)**:

- [x] **Authentication → Configuración → Política de contraseñas**: longitud mínima `10`, modo **Exigir**, **sin** marcar "forzar actualización al iniciar sesión" (dejaría fuera a quien tenga una contraseña más corta).
