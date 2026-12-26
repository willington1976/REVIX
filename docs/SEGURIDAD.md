# Seguridad de REVIX: pasos de consola

El código ya está listo. Sin estos pasos la app funciona igual que antes: App Check no se activa sin su variable.
Marca cada casilla al terminar. Proyecto de Firebase: `revix-bc8c4`.

## 0. Antes de empezar: dominios

Revisado en Vercel (proyecto `revix`) el 2026-12-26: tiene `revix-sei.vercel.app` y `revix-sooty.vercel.app`.

- [ ] Vercel → proyecto `revix` → **Settings → Domains**: agregar `revix-pruebas.vercel.app` (**no existe todavía**) y asignarlo a la rama `seguridad` (Edit → Git Branch). Si el nombre está ocupado, usa otro y cámbialo en todas las listas de abajo.
- [ ] Decidir qué pasa con `revix-sooty.vercel.app`. No está en las listas de abajo: con la clave restringida, **quien entre por ese dominio (o tenga la app instalada desde él) no podrá iniciar sesión**. Además, tocar una notificación push abre ese dominio (`public/firebase-messaging-sw.js`). Opciones: avisar a los usuarios y redirigirlo a `revix-sei`, o agregarlo a las listas de reCAPTCHA y de la clave de API.

Los enlaces de vista previa con código (`revix-xxxx-….vercel.app`) dejarán de poder iniciar sesión al restringir la clave: prueba siempre en `revix-pruebas.vercel.app`.

## 1. App Check (reCAPTCHA Enterprise)

### 1.1 Crear la clave y registrar la app

- [ ] [Google Cloud → Seguridad → reCAPTCHA](https://console.cloud.google.com/security/recaptcha?project=revix-bc8c4): habilitar **reCAPTCHA Enterprise API** y pulsar **Crear clave**: tipo **Sitio web**, basada en puntuación (sin casilla de verificación).
- [ ] Dominios de la clave: `revix-sei.vercel.app`, `revix-pruebas.vercel.app`, `localhost` (sin `https://` ni barras).
- [ ] Copiar el **ID de la clave** (la clave de sitio; es pública).
- [ ] [Firebase → App Check → Apps](https://console.firebase.google.com/project/revix-bc8c4/appcheck/apps): registrar la app web con **reCAPTCHA Enterprise** y pegar la clave de sitio. Dejar la duración del token en 1 hora.

### 1.2 Variable en Vercel

- [ ] Vercel → `revix` → **Settings → Environment Variables**: `VITE_RECAPTCHA_SITE_KEY` = clave de sitio, en **Production** y **Preview**.
- [ ] Volver a desplegar (Deployments → ⋯ → Redeploy). Las variables `VITE_` solo entran al compilar.

### 1.3 Desarrollo local (opcional)

Sin `VITE_RECAPTCHA_SITE_KEY` en tu `.env`, en local no hay App Check y no tienes que hacer nada. Si la pones:

- [ ] `npm run dev`, abrir la consola del navegador y copiar el **App Check debug token** que imprime.
- [ ] Firebase → App Check → Apps → ⋮ → **Administrar tokens de depuración** → pegarlo. Es un secreto: no lo subas al repositorio.
- [ ] Para no registrar uno por navegador, ponlo en `.env` como `VITE_APPCHECK_DEBUG_TOKEN`. Solo lo usa `npm run dev`; no entra al build.

### 1.4 Modo supervisión

- [ ] Firebase → App Check → **APIs**: dejar **Cloud Firestore** y **Storage** sin aplicar (**Supervisión**). **No pulses "Aplicar" todavía.**
- [ ] No crear `ENFORCE_APP_CHECK` en functions.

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
