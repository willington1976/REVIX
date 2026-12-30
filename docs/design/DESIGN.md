# REVIX: sistema de diseño "Grafito neutro"

Sobrio y normativo: fondo neutro, tinta para actuar y color solo cuando significa algo (ISO 7010).
Se lee al sol y se usa con una mano. Tokens en `src/styles/tokens.css` (Tailwind `@theme`); no hay colores sueltos en las pantallas.

Antes y después: `grafito/comparacion.html` · Cobertura: `COBERTURA.md`.

## Color
| Token | Valor | Uso |
|---|---|---|
| page | #F4F5F6 | fondo de página |
| surface | #FFFFFF | tarjetas, listas, barras |
| line | #ECEEF1 | divisorias |
| border | #888E97 | borde de controles y campos |
| card | #E6E8EB | borde de tarjetas, listas y barras |
| ink | #16181B | texto y botón primario |
| ink-2 / ink-3 | #5F656D / #6B7178 | texto secundario / terciario |
| red / yellow / green | #B7121F / #F3B800 / #1A6B3C | señal: pictogramas, texto suelto, botones destructivos y respuestas |

Cajas de estado (alertas e insignias con caja). Las filas de estado de Hoy usan solo `-line` y `-num`, sobre `card` blanca, con la etiqueta en ink:

| Estado | -line (borde 1px) | -soft (fondo) | -ink (texto) | -num (cifra) |
|---|---|---|---|---|
| red (peligro) | #E07B7B | #FDF3F2 | #8A1C12 | #B42318 |
| yellow (aviso) | #EBAE62 | #FEF7EC | #7A4405 | #A15C07 |
| green (correcto) | #7CC49A | #F0F8F3 | #145A32 | #1E7A45 |

## Tipografía
- `font-title`: Archivo 600 con cifras tabulares (títulos y cifras grandes; la cifra del mes en Hoy va en 500). Las cifras grandes van siempre aquí: su cero es liso; el de Atkinson (cuerpo) lleva barra.
- `font-cond`: Archivo Narrow 600 con cifras tabulares (placas y seriales).
- Cuerpo: Atkinson Hyperlegible Next 400 y 500, 16 px. No hay pesos mayores de 600.
- Solo la inicial en mayúscula. Para textos que llegan en mayúsculas desde los datos se usa `sentence` (no se cambia el texto).

Hoy crece con la altura de la pantalla: las variables `--hoy-*` de `tokens.css` van de su mínimo (640px de alto o menos) a un tope, y crecen menos cuando está "Continuar inspección".

## Forma, elevación y movimiento
**Los cambios visuales se hacen solo en `tokens.css` o en los componentes compartidos**, nunca con estilos sueltos por pantalla.
Prohibido: degradados, brillos, vidrio o blur, sombras de color o grandes y difusas, neumorfismo y animaciones con rebote.

| Token | Valor | Uso |
|---|---|---|
| radius-xs / md / xl | 4 / 10 / 12 px | casillas / botones, alertas y campos / tarjetas y hojas |
| shadow-card | 0 1px 2px .06, 0 4px 12px .05 | tarjetas y contenedores de lista |
| shadow-sheet | 0 8px 24px .12, 0 2px 6px .08 | solo hojas y ventanas de confirmación |
| shadow-button / -press | relieve y sombra corta | solo el botón primario |
| --dur-fast / base / slow | 150 / 250 / 450 ms | toque y transiciones / filas, pestañas y entradas / contador y barra |
| --ease-out / --ease-in-out | (0,0,.2,1) / (.4,0,.2,1) | curva por defecto / sacudida |

Utilidades: `card`, `list-card` (lista en tarjeta, filas con divisor), `alert-danger` / `alert-warn` / `alert-ok`, `btn-primary`, `pressable`.

## Componentes
- Bordes de 1 px; 2 px solo en el anillo de foco y la casilla actual del checklist. Sin franjas laterales.
- Listas: filas con línea fina, sin caja ni sombra por fila; la sombra va en el `list-card`.
- Botones (`ActionButton`): primario en tinta, secundario blanco con borde, `danger` solo para borrar o desactivar. 48 px mínimo; en inspección 56 px (`tap-56`).
- Campos: 48 px, etiqueta encima 14/500, error rojo debajo, autocompletado de Chrome en blanco.
- Estado en listas: pictograma de 16 px + texto del color (círculo con X, cuadrado con reloj, cuadrado con chulo, triángulo con "!"). Se distinguen en grises por la forma. Placa completa (`size="md"`) solo en la ficha.
- Avisos: `alert-*` (borde completo de 1 px, fondo tenue, radio 10 px).

## Marca e íconos
- Una sola marca: "REVI" en blanco y la "X" en `#E5484D` sobre `#16181C`, con Archivo 600 convertida a trazos (sin raya). Vista: `icono.png`. Dentro de la app, el `Logo` de texto sigue en tinta con la X en rojo.
- Se generan con `python docs/design/grafito/make_icons.py` (fontTools, brotli, Playwright); no editar los archivos a mano.

| Archivo (`public/`) | Uso | Palabra / ancho |
|---|---|---|
| icon.svg | fuente y pantalla de carga (esquinas redondeadas) | 70 % |
| pwa-192x192, pwa-512x512 | manifest `any` | 70 % |
| pwa-maskable-512 | manifest `maskable`, fondo completo | 64 % (zona segura) |
| apple-touch-icon (180) | iOS | 70 %, sin esquinas propias |
| favicon.svg, favicon-16x16, favicon-32x32 | pestaña | monograma, sin palabra |

**Favicon:** en la pestaña la palabra no se lee, así que es un monograma: la "X" roja `#E5484D` sobre `#16181C` con esquinas redondeadas. Los íconos grandes conservan "REVIX".

Manifest: `theme_color` #FFFFFF (igual que `<meta name="theme-color">`) y `background_color` #F3F4F6 (token `splash`).

## Movimiento
**Todo movimiento debe tener un propósito (confirmar, ubicar o avisar) y respetar `prefers-reduced-motion`:** se ve el estado final, sin animar ni vibrar. Vive en `tokens.css`, `lib/motion.js` y los componentes compartidos. Nada se repite en bucle salvo los puntitos de carga y las flechas mientras se sincroniza. Sin confeti, rebotes, efectos al desplazarse ni fondos animados.

| Efecto | Dónde |
|---|---|
| Contador que gira (`Odometer`), solo si el valor cambió en la sesión | "X / Y" y estados de Hoy |
| Chulo que se dibuja (`DrawCheck`): 600 ms; 200 ms en el checklist | mes completo (una vez por mes y dispositivo), "Informe cerrado", ítem OK |
| Fila que se cierra (`closeRow`) | zonas, usuarios, extintor eliminado definitivamente |
| Marco del visor verde 300 ms / rojo | escáner |
| Vibración: 30 (bien), 20-60-20 (error) | escaneo, informe cerrado, errores al guardar, ingreso fallido |
| Barra que se llena y entrada escalonada (30 ms, 12 piezas), una vez por sesión | Hoy e Inventario |
| Indicador de pestaña que se desliza (`--dur-base`, ease-out) | barra inferior y menú lateral |
| Escala 0,97 y fondo al presionar | botones, tarjetas, filas y pestañas |
| Sacudida ±4 px, 300 ms (`.field-error`, `.shake`) | errores de campo y de ingreso |
| Flechas que giran → chulo verde, se oculta a los 1,5 s | aviso "Pendiente de sincronizar" |

- **Respuesta al tocar:** tarjetas, filas y contadores pasan a 0,97 con fondo `line` (`.tap` para una fila que no sea `.card` ni hija de `.list-card`). El botón principal se encoge y baja su sombra; el secundario se encoge y oscurece su fondo. La bajada es inmediata y `--dur-fast` anima la vuelta. Con `prefers-reduced-motion`, sin escala: solo el fondo.
- **Indicador:** la barra inferior la monta `App` (no cada pantalla) y no se desmonta al cambiar de pestaña; la línea se mueve con `transform`. En el menú lateral, el resaltado se mueve igual en vertical. Con `prefers-reduced-motion`, salta sin animar.
- **Vibración:** preferencia por dispositivo (Cuenta → Preferencias, activada por defecto; `revix:vibracion` en localStorage) que respeta `vibrate` de `lib/motion.js`. Tampoco vibra con `prefers-reduced-motion` ni con la app oculta. "Probar vibración" llama a `navigator.vibrate(200)` en el mismo toque.
- Pantalla de carga (`pages/Splash.jsx`): `icon.svg` de 128px centrado sobre `splash`, sin texto (como el arranque de Android); 24px debajo, y solo tras 500 ms, tres puntos de 10px separados 10px, en `red-num`, `yellow-num` y `green-num`, con `role="status"` y etiqueta "Cargando". `animate-load-dot`: 1,2 s en bucle, ease-in-out, escala 0,6→1 y opacidad 0,25→1, desfase de 0,16 s. Con `prefers-reduced-motion` quedan quietos al 70 % de opacidad.

## Estados de carga
**Esqueletos con la forma del contenido; nunca contadores en 0 mientras se carga.** Un "0" o un "No hay…" solo aparece cuando la carga terminó y de verdad no hay datos.
- `components/Skeletons.jsx`: `Loading` (`role="status"`, `aria-busy`, "Reintentar" a los 15 s) y `Bone`. Son estáticos, en `line`: sin brillo ni pulso. Una lista muestra 6 filas con las mismas columnas en escritorio.
- El esqueleto solo se ve cuando no hay nada en caché (`lib/liveQuery.js`).

## Filtros y archivo
- **Informes, mes:** selector con "Todos los meses" y los meses con informes, del más reciente al más antiguo (`?mes=AAAA-MM`). En el celular va bajo el título; en escritorio, en la misma fila que la sede. "Ver informes del mes →" (Hoy) abre ese mes.
- **Avisos de valores inusuales:** `alert-warn` bajo capacidad y unidad; informan y no bloquean.
- **Eliminados definitivamente:** sección de solo lectura en "Eliminados" (solo admin). La hoja muestra los datos archivados y el historial, sin acciones.

## Dos distribuciones (celular y escritorio)
El corte es **1024px** (`lg:` de Tailwind). **Toda pantalla nueva debe definir su versión de escritorio.**
- **Menos de 1024px:** una columna de `--app-width` (640px, en `tokens.css`) centrada, con `BottomNav`.
- **1024px o más:** menú lateral fijo de 240px (`components/ui/SideNav.jsx`; destinos y roles en `navItems.js`, compartidos con la barra inferior y con Cuenta) y contenido de hasta 1200px, centrado en el espacio restante, con 32px de margen (envoltorio en `App.jsx`). Sin barra inferior. Hojas y confirmaciones: diálogo centrado de 480px (`Sheet`). Listas como filas con columnas y encabezado; formularios en 2 columnas, con los campos largos a todo el ancho (`lg:col-span-2`); botones de bloque hasta 480px.
- La distribución de escritorio la activa la presencia del menú (`:root:has([data-side-nav])`). **El ingreso y la inspección (`/inspect`) no tienen menú y siguen en 640px centrados.**
- Los cambios de escritorio van con `lg:` (o en el `@media` de `tokens.css`), sin tocar lo que se ve por debajo. `useDesktop` solo cuando las clases no bastan.
- **Todo elemento `fixed`** (barras, avisos, hojas) debe llevar `app-width` (o `app-width-inset` si va con `inset-x-2`): no hereda el ancho de `#root` ni el margen del menú. El velo de las hojas sí cubre toda la pantalla.

## Escritorio: tipografía, menú, encabezados y Hoy
Capturas en `escritorio/` (1280 y 1920).
- **Escala** (desde 1024px, variables `--fs-*` en `tokens.css`): 12→13, 13→14, 14→15px; texto base 15px; título de página 22px en 500 (`page-title`); cifra del mes 56px y cifras de estado 28px. Las pantallas siguen escribiendo `text-[12px|13px|14px]`: el escalón se aplica en un solo sitio.
- **Menú lateral:** arriba, organización y código OACI (gris). Pie fijo: inicial en círculo, primer nombre, rol y botón de ícono "Cerrar sesión" (con la confirmación de siempre, `LogoutSheet`). En escritorio, Cuenta no muestra la fila "Cerrar sesión".
- **Encabezado de página:** el título de la página, no la organización. `TopBar` acepta `deskTitle` (Inventario, Informes, Cuenta, Usuarios, Organización); Hoy muestra "Hoy" y la fecha en hora de Colombia. Las acciones van a la derecha del título.
- **Hoy:** fila 1, tarjeta del mes (con "Nueva inspección") y los tres estados apilados. Fila 2, solo escritorio (`components/HoyDesktop.jsx`): "Siguientes en vencer" (5 extintores activos de la sede, por recarga o hidrostática; vencido rojo, por vencer naranja, al día gris) y "Últimos informes" (3 más recientes, con PDF). Lado a lado desde 1280px; apiladas antes.
- **Tablas:** filas de unos 52px (mínimo táctil 44px); fechas y números a la derecha, igual que su encabezado.

## Contraste (`node docs/design/contrast.mjs`)
| Texto | Fondo | Uso | Ratio | Mín. | Resultado |
|---|---|---|---|---|---|
| ink #16181B | page #F4F5F6 | Texto principal sobre fondo | 16.30:1 | 4.5:1 | AA ✔ |
| ink #16181B | surface #FFFFFF | Texto principal en tarjetas, listas y barras | 17.79:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | page #F4F5F6 | Texto secundario sobre fondo | 5.39:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | surface #FFFFFF | Texto secundario en superficie | 5.88:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | line #ECEEF1 | Botón deshabilitado | 5.06:1 | 4.5:1 | AA ✔ |
| ink-3 #6B7178 | page #F4F5F6 | Texto terciario y pestañas inactivas | 4.52:1 | 4.5:1 | AA ✔ |
| ink-3 #6B7178 | surface #FFFFFF | Navegación inactiva, etiquetas de la ficha | 4.93:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | ink #16181B | Botón primario e íconos de la PWA | 17.79:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | red #B7121F | Botón destructivo y respuesta Falla | 6.73:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | green #1A6B3C | Respuesta OK marcada | 6.54:1 | 4.5:1 | AA ✔ |
| red #B7121F | surface #FFFFFF | Estado Vencido y errores de campo | 6.73:1 | 4.5:1 | AA ✔ |
| red #B7121F | page #F4F5F6 | Estado Vencido sobre fondo | 6.17:1 | 4.5:1 | AA ✔ |
| red-ink #8A1C12 | red-soft #FDF3F2 | Alertas de peligro e insignia Vencido | 8.55:1 | 4.5:1 | AA ✔ |
| red-num #B42318 | surface #FFFFFF | Cifra de la tarjeta Vencidos | 6.57:1 | 4.5:1 | AA ✔ |
| yellow-num #A15C07 | surface #FFFFFF | Cifra de la tarjeta Por vencer | 5.19:1 | 4.5:1 | AA ✔ |
| green-num #1E7A45 | surface #FFFFFF | Cifra de la tarjeta Al día | 5.35:1 | 4.5:1 | AA ✔ |
| red #B7121F | red-soft #FDF3F2 | Texto en rojo sobre fondo de peligro | 6.18:1 | 4.5:1 | AA ✔ |
| ink #16181B | red-soft #FDF3F2 | Mensaje de la pantalla de error | 16.33:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | surface #FFFFFF | Estado Conforme | 6.54:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | page #F4F5F6 | Estado Conforme sobre fondo | 5.99:1 | 4.5:1 | AA ✔ |
| green-ink #145A32 | green-soft #F0F8F3 | Aviso de éxito e insignia Conforme | 7.65:1 | 4.5:1 | AA ✔ |
| yellow-ink #7A4405 | surface #FFFFFF | Estado Por vencer | 7.90:1 | 4.5:1 | AA ✔ |
| yellow-ink #7A4405 | page #F4F5F6 | Estado Por vencer sobre fondo | 7.24:1 | 4.5:1 | AA ✔ |
| yellow-ink #7A4405 | yellow-soft #FEF7EC | Avisos, modo soporte, sin conexión | 7.43:1 | 4.5:1 | AA ✔ |
| ink #16181B | yellow #F3B800 | Reloj del pictograma Por vencer (gráfico) | 9.88:1 | 3:1 | AA ✔ |
| border #888E97 | surface #FFFFFF | Borde de inputs, selects y botones secundarios | 3.30:1 | 3:1 | AA ✔ |
| border #888E97 | page #F4F5F6 | Borde de controles sobre fondo | 3.02:1 | 3:1 | AA ✔ |
| white #FFFFFF | ink #16181B | Signo "!" del pictograma Novedad (gráfico) | 17.79:1 | 3:1 | AA ✔ |

28/28 pares cumplen AA.

El borde de controles cumple el 3:1 de WCAG 1.4.11. Es el gris más claro de la familia de #8A9099 que lo logra en
ambos fondos (#8A9099 da 2,95:1 sobre page).
