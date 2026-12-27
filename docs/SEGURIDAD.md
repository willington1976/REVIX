# Seguridad de REVIX: pasos de consola

El código ya está listo. Sin estos pasos la app funciona igual que antes: App Check no se activa sin su variable.
Marca cada casilla al terminar. Proyecto de Firebase: `revix-bc8c4`.

**Orden:**

| Cuándo | Secciones |
|---|---|
| Antes del merge | 0 (dominios) → 1.1 a 1.4 (App Check) → 3.1 (Sentry) → volver a desplegar la vista previa → 4 (pruebas) |
| Merge a `main` | Vercel despliega producción. No requiere `firebase deploy`: las reglas solo pierden funciones sin uso y functions queda igual de abierto (pueden ir en tu próximo despliegue) |
| Después del merge | 2 (clave de API) → 3.2 (alerta de functions) |
| Una semana o más después | 1.5 (pasar App Check a "Aplicar") |

Las casillas de antes (registro público de Auth, desplegar reglas y functions) ya están hechas (26/12/2026); ver `CLAUDE.md`.

## 0. Antes de empezar: dominios

Revisado en Vercel (proyecto `revix`) el 2026-12-26: tiene `revix-sei.vercel.app` y `revix-sooty.vercel.app`.

**Hecho:** `revix-sooty` redirige a `revix-sei` con 308 y `revix-pruebas` se usa como alias de vista previa.

- [x] Vercel → proyecto `revix` → **Settings → Domains**: agregar `revix-pruebas.vercel.app` (**no existe todavía**) y asignarlo a la rama `seguridad` (Edit → Git Branch). Si el nombre está ocupado, usa otro y cámbialo en todas las listas de abajo.
- [x] Decidir qué pasa con `revix-sooty.vercel.app`. No está en las listas de abajo: con la clave restringida, **quien entre por ese dominio (o tenga la app instalada desde él) no podrá iniciar sesión**. Además, tocar una notificación push abre ese dominio (`public/firebase-messaging-sw.js`). Opciones: avisar a los usuarios y redirigirlo a `revix-sei`, o agregarlo a las listas de reCAPTCHA y de la clave de API.

Los enlaces de vista previa con código (`revix-xxxx-….vercel.app`) dejarán de poder iniciar sesión al restringir la clave: prueba siempre en `revix-pruebas.vercel.app`.

## 1. App Check (reCAPTCHA Enterprise)

**Hecho (1.1 a 1.4):** clave reCAPTCHA «REVIX web» creada, app registrada en App Check con Fraud Defense, `VITE_RECAPTCHA_SITE_KEY` en Vercel (Production y Preview) y APIs en supervisión.

### 1.1 Crear la clave y registrar la app

- [x] [Google Cloud → Seguridad → reCAPTCHA](https://console.cloud.google.com/security/recaptcha?project=revix-bc8c4): habilitar **reCAPTCHA Enterprise API** y pulsar **Crear clave**: tipo **Sitio web**, basada en puntuación (sin casilla de verificación).
- [x] Dominios de la clave: `revix-sei.vercel.app`, `revix-pruebas.vercel.app`, `localhost` (sin `https://` ni barras).
- [x] Copiar el **ID de la clave** (la clave de sitio; es pública).
- [x] [Firebase → App Check → Apps](https://console.firebase.google.com/project/revix-bc8c4/appcheck/apps): registrar la app web con **reCAPTCHA Enterprise** y pegar la clave de sitio. Dejar la duración del token en 1 hora.

### 1.2 Variable en Vercel

- [x] Vercel → `revix` → **Settings → Environment Variables**: `VITE_RECAPTCHA_SITE_KEY` = clave de sitio, en **Production** y **Preview**.
- [x] Volver a desplegar (Deployments → ⋯ → Redeploy). Las variables `VITE_` solo entran al compilar.

### 1.3 Desarrollo local (opcional)

Sin `VITE_RECAPTCHA_SITE_KEY` en tu `.env`, en local no hay App Check y no tienes que hacer nada. Si la pones:

- [x] `npm run dev`, abrir la consola del navegador y copiar el **App Check debug token** que imprime.
- [x] Firebase → App Check → Apps → ⋮ → **Administrar tokens de depuración** → pegarlo. Es un secreto: no lo subas al repositorio.
- [x] Para no registrar uno por navegador, ponlo en `.env` como `VITE_APPCHECK_DEBUG_TOKEN`. Solo lo usa `npm run dev`; no entra al build.

### 1.4 Modo supervisión

- [x] Firebase → App Check → **APIs**: dejar **Cloud Firestore** y **Storage** sin aplicar (**Supervisión**). **No pulses "Aplicar" todavía.**
- [x] No crear `ENFORCE_APP_CHECK` en functions.

### 1.5 Cuándo y cómo pasar a "Aplicar"

Requisitos, todos:

- [ ] Al menos 7 días de métricas desde que producción salió con la clave.
- [ ] En App Check → APIs, las solicitudes **verificadas** son prácticamente el 100 % y lo demás tiene explicación (tus scripts con cuenta de servicio no cuentan: el Admin SDK no usa App Check).
- [ ] Todos los inspectores aceptaron el aviso de actualización. Una versión vieja instalada no envía token y quedaría bloqueada.
- [ ] Probado en un celular real: abrir la app sin señal, hacer una inspección con foto, recuperar señal y ver que todo sube.
- [ ] Revisada la cuota gratuita de reCAPTCHA Enterprise en Google Cloud.

Orden, con un par de días entre cada uno:

- [ ] **Functions**: crear `functions/.env` (no se sube a git) con la línea `ENFORCE_APP_CHECK=true` y ejecutar `firebase deploy --only functions --project revix-bc8c4`. Probar crear, desactivar y eliminar un usuario.
- [ ] **Storage**: App Check → APIs → Storage → **Aplicar**. Probar fotos y logo en el PDF.
- [ ] **Firestore**: App Check → APIs → Cloud Firestore → **Aplicar**. Probar inventario e inspección.

Para volver atrás: **Anular la aplicación** en la consola (tarda unos minutos); en functions, quitar la línea y desplegar de nuevo.

## 2. Restricción de la clave de API

La clave web de Firebase es pública (va en el código y en `firebase-messaging-sw.js`); restringirla limita desde dónde y para qué sirve.

[Google Cloud → APIs y servicios → Credenciales](https://console.cloud.google.com/apis/credentials?project=revix-bc8c4) → **Browser key (auto created by Firebase)**. Antes de guardar, confirma que es la misma que usa la app (`VITE_FIREBASE_API_KEY` en Vercel).

Hazlo **después** de la sección 0 (dominios), y anota las restricciones actuales por si hay que volver.

- [ ] **Restricciones de aplicaciones** → Sitios web, exactamente:
  ```
  https://revix-sei.vercel.app/*
  https://revix-pruebas.vercel.app/*
  http://localhost:5173/*
  https://revix-bc8c4.firebaseapp.com/*
  ```
  (`revix-sooty` según lo decidido en la sección 0. `vite preview` usa el puerto 4173 y quedará bloqueado; usa `npm run dev`.)
- [ ] **Restricciones de API** → Restringir clave, marcar exactamente estas 7:

  | API en la consola | Servicio | La usa |
  |---|---|---|
  | Identity Toolkit API | `identitytoolkit.googleapis.com` | Inicio de sesión y cambio de contraseña |
  | Token Service API | `securetoken.googleapis.com` | Renovar la sesión |
  | Cloud Firestore API | `firestore.googleapis.com` | Datos |
  | Cloud Storage for Firebase API | `firebasestorage.googleapis.com` | Fotos y logos |
  | Firebase Installations API | `firebaseinstallations.googleapis.com` | Notificaciones |
  | FCM Registration API | `fcmregistrations.googleapis.com` | Token de notificaciones |
  | Firebase App Check API | `firebaseappcheck.googleapis.com` | App Check |

  Cloud Functions no usa la clave. reCAPTCHA Enterprise usa su clave de sitio, no esta. **No** agregues *Generative Language API*.
- [ ] Guardar, esperar 5 minutos y probar en producción: iniciar sesión, ver el inventario, subir una foto, aceptar las notificaciones.

Si algo responde `403` con `API_KEY_SERVICE_BLOCKED` o `API_KEY_HTTP_REFERRER_BLOCKED`, el mensaje dice qué API o dominio falta. La [tabla oficial](https://firebase.google.com/docs/projects/api-keys) lista además *Firebase Management API* y *Cloud Logging API* para todos los productos; el SDK que usa la app no las llama, agrégalas solo si aparece ese error.

## 3. Monitoreo de errores

### 3.1 Sentry (frontend) — pendiente, opcional

El código no envía correos, nombres ni fotos: no identifica al usuario, no guarda migas de navegación, borra correos, imágenes y tokens de las URLs, y muestrea el 5 % de las trazas.

- [ ] Crear cuenta gratis en [sentry.io/signup](https://sentry.io/signup/) (plan **Developer**). Elegir la región de datos **US** o **EU**: no se puede cambiar después.
- [ ] **Create Project** → plataforma **React** → nombre `revix-web`. No sigas el asistente de instalación: ya está hecho.
- [ ] Copiar el **DSN** (Settings → Projects → revix-web → Client Keys).
- [ ] Vercel → `revix` → **Settings → Environment Variables**: `VITE_SENTRY_DSN` en **Production** y **Preview**, y volver a desplegar.
- [ ] En Sentry, Settings → Security & Privacy: activar **Prevent Storing of IP Addresses** y **Data Scrubber**.
- [ ] En Settings → Projects → revix-web → **Client Keys → Allowed Domains**: `revix-sei.vercel.app`, `revix-pruebas.vercel.app`.
- [ ] Alertas → confirmar que existe la regla de correo para errores nuevos.

Las pilas de error se verán minificadas (no se suben *source maps*).

### 3.2 Alerta de errores en Cloud Functions

Abrir [Cloud Shell](https://shell.cloud.google.com/?project=revix-bc8c4), cambiar `TU_CORREO` y pegar todo el bloque:

```bash
CORREO="TU_CORREO"
gcloud config set project revix-bc8c4
CANAL=$(gcloud beta monitoring channels create \
  --display-name="REVIX alertas" --type=email \
  --channel-labels=email_address="$CORREO" --format="value(name)")

cat > revix-alerta.json <<JSON
{
  "displayName": "REVIX: errores en Cloud Functions",
  "combiner": "OR",
  "conditions": [{
    "displayName": "Una function registró un error",
    "conditionMatchedLog": {
      "filter": "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=(\"checkextinguisherexpiry\" OR \"createorguser\" OR \"setorguserdisabled\" OR \"deleteorguser\") AND severity>=ERROR"
    }
  }],
  "alertStrategy": { "notificationRateLimit": { "period": "3600s" }, "autoClose": "86400s" },
  "notificationChannels": ["$CANAL"]
}
JSON

gcloud monitoring policies create --policy-from-file=revix-alerta.json
```

- [x] Ejecutado (26/12/2026). Verificar en **Monitoring → Alerting** que aparece la política.
- [x] (26/12/2026, las cuatro) Comprobar que el filtro encuentra tus functions: en **Logging → Logs Explorer**, pegar el filtro sin `AND severity>=ERROR` (deben salir registros).

Llega como máximo un correo por hora. Si agregas una function, añade su nombre (en minúsculas) al filtro.

### 3.3 Prueba de restauración del respaldo

- [x] 26/12/2026: la copia diaria de las 19:44 UTC se restauró en una base aparte (`prueba-restauracion`), se verificaron los datos (`organizations/EYP/extinguishers` y la colección antigua `airports`) y se eliminó la base.

### 3.4 Política de contraseñas

- [x] 26/12/2026: **Authentication → Configuración → Política de contraseñas** en modo **Exigir**, mínimo 10, sin forzar la actualización al iniciar sesión. El correo de recuperación llega con el nombre REVIX (detalle en [`AUTH.md`](AUTH.md)).

## 4. Probar la vista previa antes del merge

La CSP (`vercel.json`) ya no está en modo reporte: el navegador **bloquea** lo que no esté en la lista. En `revix-pruebas.vercel.app`, con las herramientas del navegador abiertas (F12 → Consola, filtrar `Content Security Policy`), en computador y en un celular:

- [x] Iniciar sesión, cerrar, volver a entrar; recargar y seguir dentro. Cambiar la contraseña en Mi cuenta.
- [x] Inventario: lista, filtros, detalle de un extintor, crear y editar.
- [x] Fotos: tomar o subir una en el detalle y verla tras recargar.
- [x] Escáner QR: abre la cámara y lee una etiqueta real.
- [x] Inspección completa con foto y **PDF** al finalizar; volver a descargarlo desde Informes, en una organización **con logo** (el logo debe salir en el PDF).
- [x] **Etiquetas QR** (lote e individual): se descargan y se leen.
- [x] Usuarios: crear, desactivar y eliminar uno de prueba (Cloud Functions).
- [x] Aceptar las notificaciones: en la consola aparece `FCM token registered`.
- [x] Sin señal: la app abre y deja inspeccionar; al volver la señal se suben las fotos.

La vista previa usa los **mismos datos de producción**: prueba con datos que puedas borrar (los informes no se pueden editar).

Es normal ver bloqueado `vercel.live` (la barra de comentarios de Vercel en las vistas previas). Cualquier otro bloqueo: anota la línea completa de la consola antes del merge.

**Si aparece `vercel.com/sso-api`** (o *Failed to fetch dynamically imported module*) en una vista previa: la app abrió desde su caché pero la sesión de Vercel ya no vale para ese despliegue. Recargar no basta, porque el service worker responde sin pasar por Vercel: F12 → Application → Service workers → marcar **Bypass for network**, recargar, iniciar sesión en Vercel y desmarcar. En producción no ocurre (no tiene esa protección).

**Si hay que corregir la CSP después:** las apps instaladas guardan `index.html` con sus cabeceras. Un cambio solo en `vercel.json` no lo renueva; hace falta que el mismo despliegue cambie algo del código.
