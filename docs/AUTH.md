# Recuperación de contraseña

El enlace "¿Olvidaste tu contraseña?" del ingreso usa `sendPasswordResetEmail` (idioma `es`). El correo abre la página de Firebase en `revix-bc8c4.firebaseapp.com`; al guardar la nueva contraseña, el usuario vuelve a REVIX e ingresa con ella.

La respuesta en pantalla es la misma exista o no el correo (protección de enumeración de correos): no cambiarla.

## Pasos de consola

[Firebase Console](https://console.firebase.google.com/project/revix-bc8c4/authentication/emails) → **Authentication → Plantillas → Restablecimiento de contraseña**:

- [ ] **Idioma de la plantilla**: español (selector de idioma al pie de la lista de plantillas).
- [ ] **Editar** (lápiz) → **Nombre del remitente**: `REVIX`.
- [ ] **Asunto**: `Restablece tu contraseña de REVIX`.
- [ ] **Mensaje** (conserva `%LINK%` y `%EMAIL%` tal cual):
  ```html
  <p>Hola:</p>
  <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta de REVIX (%EMAIL%).</p>
  <p><a href='%LINK%'>Crear una nueva contraseña</a></p>
  <p>Usa mínimo 10 caracteres.</p>
  <p>Si no pediste este cambio, ignora este correo: tu contraseña sigue igual.</p>
  <p>Equipo REVIX</p>
  ```
  Si la consola no deja editar el cuerpo (Firebase lo bloquea en algunos proyectos para evitar spam), guarda remitente y asunto y deja el texto por defecto en español.
- [ ] Guardar y probar con tu propio correo: pedir el enlace, crear la contraseña e ingresar.

## Mínimo de 10 caracteres

La página de Firebase **no** exige 10 caracteres por sí sola (acepta 6). Para exigirlo:

- [ ] **Authentication → Configuración → Política de contraseñas**: longitud mínima `10`, modo **Exigir**, **sin** marcar "forzar actualización al iniciar sesión" (dejaría fuera a quien tenga una contraseña más corta).
