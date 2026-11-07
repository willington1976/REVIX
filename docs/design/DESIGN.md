# REVIX: sistema de diseño "Tarjeta de inspección"

Prototipo: `docs/design/preview.html` (abrir en el navegador; el checklist es interactivo y el botón "Repetir estampado" reproduce la animación). Capturas: `docs/design/preview-*.png` (`python docs/design/capture.py [nombres]`, Playwright, deviceScaleFactor 2).

**Revisión v2** (ajustes tras la primera aprobación de dirección): placas de estado en lugar de sellos, nuevo logotipo, checklist rehecho, pantallas nuevas, cifras siempre en Archivo y la regla para la Etapa 2.

## 1. Concepto

REVIX no se diseña como un "dashboard SaaS", sino como los objetos que el inspector ya conoce:

- **La tarjeta de cartulina que cuelga del extintor** (`InspectionTag`): cartulina manila, esquinas superiores troqueladas, ojal para el gancho, campos con reglas de formulario, meses perforados (punto lleno = mes inspeccionado) y un área "Sello del inspector".
- **La placa de señalización ISO 7010 / ISO 3864** (`StatusPlate`): el estado de un extintor se lee por su forma y su pictograma, no por un color de fondo.
- **El sello de caucho**, reservado a un solo momento: al terminar la inspección el sello del inspector se estampa en la tarjeta.
- **La retícula de plano técnico**, solo detrás de la tarjeta (ingreso, confirmación y error de primer ingreso).

El usuario manda sobre la estética: inspectores, brigadistas y responsables SG-SST caminando por bodegas, patios y muelles, al sol o con poca luz, a veces con guantes, con el celular en una mano y prisa.

## 2. Decisiones y su justificación

### Estados: placas, no sellos

| Estado | Placa | Forma |
|---|---|---|
| CONFORME | Cuadrado verde `#1A6B3C` con chulo blanco | cuadrado |
| POR VENCER | Triángulo amarillo señal `#F3B800` con borde y reloj en tinta | triángulo con contorno |
| VENCIDO | Círculo rojo seguridad `#B7121F` con X blanca | círculo |
| NOVEDAD | Triángulo de tinta con "!" amarillo | triángulo sólido |

Placa plana, sin rotación, borde de 2 px, texto en Archivo condensada en mayúsculas y siempre en tinta (el contraste no depende del tono). Tamaños: `sm` (pictograma de 22 px, listas) y `md` (36 px, ficha). El style tile incluye la misma fila en escala de grises: las cuatro siguen siendo distintas, requisito para daltonismo y para pantallas lavadas por el sol. El sello con borde doble y rotación **solo** existe en la confirmación.

### Marca y encabezado

- Logotipo: "REVIX" en Archivo condensada (62 %) peso 900. La X va en rojo seguridad y escalada ~10 % en vertical y ~3 % en horizontal, de modo que sus trazos son algo más largos que los del resto de letras. Debajo, "INSPECCIÓN DE EXTINTORES" en mayúsculas espaciadas (solo en la versión grande, del login). Versión compacta (26 px) en los encabezados.
- Encabezado del flujo de inspección: logotipo compacto, separador vertical, "ID. EQUIPO" con el serial a 32 px y botón QR de 56 px para re-escanear. Debajo, una línea con zona y tipo.
- Si la organización tiene `logoUrl`, su logo se muestra a 28 px junto al nombre (parte del día y cuenta). El prototipo usa una marca de ejemplo.

### Tipografía

| Rol | Fuente | Por qué |
|---|---|---|
| Títulos, preguntas, seriales, **todas las cifras**, sellos, botones, etiquetas de la tarjeta | **Archivo** (variable, eje de ancho 62–125, usada a 62 % y 75 %) | Condensada de aspecto industrial, de rótulo y placa. Cabe "EXT-0142" a 44 px en una banda de 358 px y su `tnum` funciona (verificado midiendo "1111" y "0000": mismo ancho con `tabular-nums`). Una sola familia variable cubre todos los anchos. |
| Cuerpo, campos, ayudas | **Atkinson Hyperlegible Next** | Del Braille Institute, pensada para baja visión: distingue 0/O y 1/l/I. |

**Regla de cifras.** Fechas, horas, seriales y cantidades van SIEMPRE en Archivo con `tabular-nums`. Dentro de un párrafo en Atkinson, la cifra se envuelve en `<span class="n">` (Archivo 75 %, peso 600, 1,1 em). En la Etapa 2 será un componente `<Num>`; el prototipo lo hace con un script que envuelve los números del texto.

**Cero sin barra.** Se probó renderizando "0 O 1 l 2026" con `zero`, `ss01` a `ss06`, `cv01` a `cv03`, `salt`, `case`, `tnum`, `pnum` y `onum` sobre la versión de Atkinson Hyperlegible Next que sirve Google Fonts: ninguna cambia el dibujo (los 17 renders son idénticos). No hay cero sin barra por OpenType en esa versión, así que Atkinson no se usa para cifras. Si en el futuro se autoaloja la fuente completa, conviene repetir la prueba.

Escala (px): 132 cifra héroe · 44 serial y título de pantalla · 30 pregunta del ítem · 22–24 encabezados de lista · 17 cuerpo · 15 secundario · 12 etiqueta de campo de la tarjeta. Ningún texto de lectura baja de 13 px.

Carga en la app (Etapa 2): `<link rel="preconnect">` más `<link rel="stylesheet">` en `index.html`, retirando el `@import` de `index.css` que genera el warning de PostCSS, con `display=swap`.

### Color

| Token | Hex | Uso |
|---|---|---|
| `paper` | #EEE9DD | Fondo general. Cálido y mate, sin el deslumbramiento del blanco puro. |
| `card` | #F8F4EA | Superficies: campos, filas, placas, navegación. |
| `tag` | #F2E4BA | Cartulina manila. Solo la tarjeta del extintor. |
| `ink` | #1D1B17 | Texto, trazos, foco y fondo del visor de cámara. |
| `ink-2` | #57514A | Texto secundario. |
| `rule` | #8C8273 | Bordes de campos y filas (≥3:1). |
| `red` | #B7121F | Rojo seguridad: vencido, no cumple, peligro y la acción primaria de cada pantalla. |
| `yellow` | #F3B800 | Amarillo señal: por vencer y avisos. Solo relleno, siempre con texto en tinta. |
| `green` | #1A6B3C | Verde de condición segura: conforme, cumple. |

Sin azul. En el manómetro **nunca** hay amarillo: arco rojo (izquierda, descargado, "Recargar"), verde (centro, "OK") y rojo (derecha, "Sobrecargado"). El ocre del sello POR VENCER de la v1 desapareció junto con el sello.

### Forma, tamaños y toque

- Radios de 4 px (máx. 8 px, solo en el Sheet). Sin sombras: al sol los bordes siguen viéndose y las sombras no.
- Mínimo 56 px en todo lo tocable del flujo; 64 px en la acción principal y 72 px en Cumple / No cumple.
- La acción principal está fija abajo, al alcance del pulgar.

### Checklist

- Cada ítem es una **pregunta** en grande ("¿El manómetro está en la zona verde?") con una ayuda corta debajo y una ilustración plana en SVG (sin brillos ni sombras) propia de cada uno de los nueve ítems.
- Progreso: "Ítem 4 de 9" (sin porcentaje) y nueve casillas con su resultado: chulo, X o vacía; la actual con borde grueso.
- Cumple (verde) y No cumple (rojo con contorno) con igual tamaño y peso. **Cumple avanza solo** al siguiente ítem con una transición de 0,18 s; no hay botón "Siguiente".
- **No cumple** despliega en la misma pantalla un campo de observación obligatorio y el botón "Registrar novedad" (deshabilitado hasta escribir). En los ítems que cumplen la observación es opcional, un campo plegado "Agregar observación".
- Pie: solo "Anterior" (secundario) y "Pausar" (texto). Sin franjas decorativas, texturas, versión ni eslóganes.

### Movimiento

Una sola secuencia, con propósito, en la confirmación: primero se **perfora** el punto del mes actual (0,35 s, escala 1,5 → 1) y luego **cae el sello** del inspector (0,5 s) y la tarjeta acusa el golpe. El sello va en el área "Sello del inspector" y no tapa los meses. Con `prefers-reduced-motion: reduce` todo aparece en su estado final; la transición del checklist también se desactiva. No hay skeletons pulsantes.

## 3. Pantallas del prototipo

| Id | Pantalla | Captura |
|---|---|---|
| a | Ingreso | `preview-login.png` |
| b | Parte del día | `preview-dashboard.png` |
| c | Inventario | `preview-inventario.png` |
| d | Ficha del extintor (admin, con botón "Más") | `preview-ficha.png` |
| d2 | Ficha: Sheet con Etiqueta QR, Editar datos y Dar de baja | `preview-ficha-mas.png` |
| d3 | Ficha: confirmación de baja | `preview-ficha-baja.png` |
| e | Checklist, ítem que cumple | `preview-checklist.png` |
| e2 | Checklist, No cumple con observación obligatoria | `preview-checklist-novedad.png` |
| f | Confirmación con sello | `preview-confirmacion.png` |
| g | Escáner QR | `preview-escaner.png` |
| h | Foto y firma (con resumen de novedades) | `preview-foto-firma.png` |
| i | Informes | `preview-informes.png` |
| j | Cuenta (admin) | `preview-cuenta.png` |
| j2 | Cuenta (superadmin, modo soporte) | `preview-cuenta-soporte.png` |
| k | Inventario vacío | `preview-estado-vacio.png` |
| k2 | Sin conexión en el primer ingreso | `preview-estado-error.png` |
| – | Style tile | `preview-style-tile.png` |

Notas de comportamiento reflejadas en el prototipo:

- El inspector solo ve Historial e Inspeccionar en la ficha; el botón "Más" es solo del administrador.
- En modo soporte, la banda amarilla fija "Modo soporte — {org} — solo lectura" va bajo la barra de estado en **todas** las pantallas, no solo en Cuenta.
- El escáner es la única pantalla oscura: el visor de cámara es oscuro por naturaleza y el texto sobre tinta tiene 14,19:1.
- "Olvidé mi contraseña" en el login es un **requisito de la Etapa 2**: se implementa con `sendPasswordResetEmail`; si no se implementa, se quita.
- Las pantallas e, e2, h y f usan equipos distintos a propósito: e sigue un extintor que cumple; e2 y h siguen uno con novedad (EXT-0150); f cierra un flujo conforme (EXT-0215).

## 4. Contraste WCAG AA

Verificado con `node docs/design/contrast.mjs` (sin dependencias; termina con código 1 si algún par falla):

| Texto | Fondo | Uso | Ratio | Mín. | Resultado |
|---|---|---|---|---|---|
| ink #1D1B17 | paper #EEE9DD | Texto principal sobre fondo | 14.19:1 | 4.5:1 | AA ✔ |
| ink #1D1B17 | card #F8F4EA | Texto principal sobre superficie | 15.65:1 | 4.5:1 | AA ✔ |
| ink #1D1B17 | tag #F2E4BA | Texto en la tarjeta de inspección | 13.58:1 | 4.5:1 | AA ✔ |
| ink2 #57514A | paper #EEE9DD | Texto secundario sobre fondo | 6.47:1 | 4.5:1 | AA ✔ |
| ink2 #57514A | card #F8F4EA | Texto secundario sobre superficie | 7.13:1 | 4.5:1 | AA ✔ |
| ink2 #57514A | tag #F2E4BA | Etiquetas de campo en la tarjeta | 6.18:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | red #B7121F | Botón primario / banda roja | 6.73:1 | 4.5:1 | AA ✔ |
| red #B7121F | paper #EEE9DD | Sello VENCIDO, botón peligro | 5.56:1 | 4.5:1 | AA ✔ |
| red #B7121F | card #F8F4EA | Sello VENCIDO sobre superficie | 6.13:1 | 4.5:1 | AA ✔ |
| red #B7121F | tag #F2E4BA | Sello VENCIDO sobre la tarjeta | 5.32:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | paper #EEE9DD | Sello CONFORME | 5.40:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | card #F8F4EA | Sello CONFORME sobre superficie | 5.95:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | tag #F2E4BA | Sello CONFORME sobre la tarjeta | 5.16:1 | 4.5:1 | AA ✔ |
| ink #1D1B17 | yellow #F3B800 | Texto sobre amarillo señal | 9.55:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | green #1A6B3C | Casilla CUMPLE y chulo de la placa CONFORME | 6.54:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | red #B7121F | X de la placa VENCIDO y botón NO CUMPLE seleccionado (gráfico) | 6.73:1 | 3:1 | AA ✔ |
| yellow #F3B800 | ink #1D1B17 | Signo "!" de la placa NOVEDAD sobre tinta (gráfico) | 9.55:1 | 3:1 | AA ✔ |
| ink #1D1B17 | card #F8F4EA | Texto de las placas de estado | 15.65:1 | 4.5:1 | AA ✔ |
| paper #EEE9DD | ink #1D1B17 | Texto sobre el visor de cámara | 14.19:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | yellow #F3B800 | Barra de estado: verde junto a amarillo (gráfico) | 3.63:1 | 3:1 | AA ✔ |
| red #B7121F | yellow #F3B800 | Barra de estado: rojo junto a amarillo (gráfico) | 3.74:1 | 3:1 | AA ✔ |
| white #FFFFFF | ink #1D1B17 | Casilla / nav activa invertida | 17.19:1 | 4.5:1 | AA ✔ |
| rule #8C8273 | paper #EEE9DD | Bordes de campos (componente UI) | 3.12:1 | 3:1 | AA ✔ |
| rule #8C8273 | card #F8F4EA | Bordes de campos sobre superficie (UI) | 3.44:1 | 3:1 | AA ✔ |

24/24 pares cumplen AA.


## 5. Patrones genéricos de IA que se eliminaron

| Antes | Ahora |
|---|---|
| Inter + JetBrains Mono | Archivo condensada (títulos, cifras) + Atkinson Hyperlegible Next (cuerpo) |
| Tema navy oscuro (#0A0F1E, #1E293B) y paleta slate | Modo claro de papel cálido y tinta, pensado para el sol |
| Azul #1D6FE8 como acento | Sin azul. Rojo seguridad solo para la acción primaria y el peligro |
| Tarjetas con borde izquierdo de color | Filas con regla inferior; la tarjeta de inspección es el único "card" |
| Badges tipo píldora | Placas de señalización con pictograma geométrico por estado |
| Grilla de 4 stat-cards idénticas | Una cifra grande (% del mes), una barra segmentada y su leyenda con pictogramas |
| Cientos de hex inline | Tokens CSS (`src/styles/tokens.css` y `@theme` en la Etapa 2) |
| Emojis en el checklist | Íconos de trazo lucide e ilustraciones planas propias por ítem |
| Gradientes, glass, sombras difusas | Superficies planas, bordes en tinta |
| Skeletons pulsantes | Texto de estado; la única animación es perforar el mes y estampar el sello |
| Etiquetas en mayúsculas espaciadas por todos lados | Sentence case; mayúsculas solo en botones, placas, campos de la tarjeta y el subtítulo del logotipo |

## 6. Regla para la Etapa 2

**El prototipo es REFERENCIA VISUAL, no especificación funcional.** En la Etapa 2:

- Ninguna funcionalidad existente se elimina ni se oculta.
- Antes de rediseñar cada página, se lista lo que hace hoy (acciones por rol, campos, validaciones, estados de carga y error) y se verifica al terminar. Esa lista va en el mensaje del commit de la página.
- Si el checklist actual usa otra lógica de avance o de observaciones, el diseño se adapta sin romper cómo se guarda el informe. "Cumple avanza solo" y "No cumple exige observación" son comportamientos del prototipo que solo se aplican si caben en el modelo de datos vigente; si no, se documenta la diferencia.
- Solo cambia la presentación: JSX de layout, clases y CSS. Datos, rutas, Firebase, reglas, functions, scripts y pruebas no se tocan.
