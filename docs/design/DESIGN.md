# REVIX: sistema de diseño "Tarjeta de inspección"

Prototipo: `docs/design/preview.html` (abrir en el navegador). Capturas: `docs/design/preview-*.png` (generadas con `python docs/design/capture.py`, Playwright, deviceScaleFactor 2).

## 1. Concepto

REVIX no se diseña como un "dashboard SaaS", sino como los objetos que el inspector ya conoce:

- **La tarjeta de cartulina que cuelga del extintor.** Es el componente central (`InspectionTag`): cartulina manila, esquinas superiores troqueladas, ojal reforzado para el gancho, campos con reglas de formulario, una fila de meses perforados (punto lleno = mes inspeccionado) y un recuadro para el sello del inspector.
- **El sello de caucho.** Los estados no son píldoras sino sellos: borde doble, mayúsculas condensadas y una leve rotación. Al terminar una inspección, el sello CONFORME *se estampa* sobre la tarjeta.
- **La señalización ISO 7010 / ISO 3864.** Rojo, amarillo y verde conservan su significado normativo. Nunca decoran.
- **La retícula de plano técnico.** Aparece sólo detrás de la tarjeta (ingreso y confirmación), como la mesa donde se apoya el documento.

El usuario manda sobre la estética: inspectores, brigadistas y responsables SG-SST caminando por bodegas, patios y muelles, al sol o con poca luz, a veces con guantes, con el celular en una mano y prisa.

## 2. Decisiones y su justificación

### Tipografía

| Rol | Fuente | Por qué |
|---|---|---|
| Títulos, seriales, cifras, sellos, botones, etiquetas de la tarjeta | **Archivo** (variable, eje de ancho 62–125, usada a 62 % y 75 %) | Grotesca de Omnibus-Type pensada para alto rendimiento en pantalla e impresión. Su versión condensada tiene el carácter de las placas y rótulos industriales, cabe "EXT-0142" a 44 px en una banda de 358 px y cifras tabulares reales (`tnum`) para que fechas y contadores no "bailen". Una sola familia variable cubre todos los anchos: menos peso de descarga para una PWA offline. |
| Cuerpo, campos, ayudas | **Atkinson Hyperlegible Next** | Diseñada por el Braille Institute para baja visión: diferencia 0/O, 1/l/I, y el cero lleva marca. Ese es exactamente el problema de leer un serial al sol, con reflejo, o con la vista cansada al final del turno. |

Escala (px): 132 cifra héroe · 44 serial y título de pantalla · 27 título de ítem · 22 encabezados de lista · 17 cuerpo · 15 secundario · 12 etiqueta de campo de la tarjeta (única etiqueta en mayúsculas, porque así se imprime en las tarjetas reales). Ningún texto de lectura baja de 13 px.

Carga correcta en la app (Etapa 2): `<link rel="preconnect">` + `<link rel="stylesheet">` en `index.html`, eliminando el `@import` de `index.css` que hoy genera el warning de PostCSS, y `font-display: swap` para que el texto aparezca aun sin red.

### Color

| Token | Hex | Uso |
|---|---|---|
| `paper` | #EEE9DD | Fondo general. Cálido y mate, sin el deslumbramiento del blanco puro al sol. |
| `card` | #F8F4EA | Superficies: campos, filas, barra de navegación. |
| `tag` | #F2E4BA | Cartulina manila. **Solo** la tarjeta del extintor. |
| `ink` | #1D1B17 | Texto y trazos. |
| `ink-2` | #57514A | Texto secundario. |
| `rule` | #8C8273 | Bordes de campos y filas (≥3:1 para componentes). |
| `red` | #B7121F | Rojo seguridad: vencido, peligro y la acción primaria de cada pantalla. |
| `yellow` | #F3B800 | Amarillo señal: solo relleno (barra de estado, aviso), siempre con texto en tinta. |
| `ochre` | #7A5200 | Tinta del sello POR VENCER: la versión legible del amarillo sobre papel. |
| `green` | #1A6B3C | Verde de condición segura: CONFORME, CUMPLE. |

Sin azul. NOVEDAD se sella en tinta negra con el triángulo de advertencia para no confundirse con POR VENCER (ocre) ni con VENCIDO (rojo). Cada estado se distingue también por forma o texto, nunca solo por color (daltonismo, pantallas lavadas por el sol).

### Forma

- Radios de 4 px (máx. 8 px). Las tarjetas son de papel, no burbujas.
- Bordes de 2 px en tinta para lo interactivo; 1 px en `rule` para separar filas. Sin sombras: al sol las sombras suaves desaparecen, los bordes no.
- El dashboard no tiene tarjetas: es un parte del día, una sola columna leída de arriba abajo.

### Tamaños y toque

- Mínimo 56 px de alto en todo lo tocable del flujo de inspección; 64 px en la acción principal y 72 px en CUMPLE / NO CUMPLE (se tocan con guantes y con el pulgar).
- La acción principal está siempre fija abajo, al alcance del pulgar con una sola mano.
- El progreso del checklist son casillas perforadas: se ve cuánto falta sin leer.

### Movimiento

Una sola animación con propósito: el sello CONFORME cae sobre la tarjeta (escala 1,7 → 1 con un pequeño rebote, 0,5 s) y la tarjeta acusa el golpe 3 px. Confirma que la inspección quedó registrada. Con `prefers-reduced-motion: reduce` el sello aparece ya estampado. No hay skeletons pulsantes: los estados de carga usarán texto ("Cargando inventario de CEDI Funza").

## 3. Contraste WCAG AA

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
| ochre #7A5200 | paper #EEE9DD | Sello POR VENCER | 5.71:1 | 4.5:1 | AA ✔ |
| ochre #7A5200 | card #F8F4EA | Sello POR VENCER sobre superficie | 6.30:1 | 4.5:1 | AA ✔ |
| ochre #7A5200 | tag #F2E4BA | Sello POR VENCER sobre la tarjeta | 5.46:1 | 4.5:1 | AA ✔ |
| ink #1D1B17 | yellow #F3B800 | Texto sobre amarillo señal | 9.55:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | green #1A6B3C | Casilla CUMPLE marcada | 6.54:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | ink #1D1B17 | Casilla / nav activa invertida | 17.19:1 | 4.5:1 | AA ✔ |
| rule #8C8273 | paper #EEE9DD | Bordes de campos (componente UI) | 3.12:1 | 3:1 | AA ✔ |
| rule #8C8273 | card #F8F4EA | Bordes de campos sobre superficie (UI) | 3.44:1 | 3:1 | AA ✔ |

21/21 pares cumplen AA.

## 4. Patrones genéricos de IA que se eliminaron

| Antes | Ahora |
|---|---|
| Inter + JetBrains Mono | Archivo condensada (títulos, cifras) + Atkinson Hyperlegible Next (cuerpo) |
| Tema navy oscuro (#0A0F1E, #1E293B) y paleta slate | Modo claro de papel cálido y tinta, pensado para el sol |
| Azul #1D6FE8 como acento | Sin azul. Rojo seguridad solo para la acción primaria y el peligro |
| Tarjetas con borde izquierdo de color | Filas con regla inferior y la tarjeta de inspección como único "card" |
| Badges tipo píldora | Sellos de caucho: borde doble, mayúsculas condensadas, rotación leve |
| Grilla de 4 stat-cards idénticas | Una cifra grande (% inspeccionado del mes), una barra segmentada y su leyenda |
| Cientos de hex inline | Tokens CSS (`src/styles/tokens.css` + `@theme` en la Etapa 2) |
| Emojis en el checklist (⏱ 📌 🔒 🎨) | Íconos de trazo lucide y un dibujo propio del manómetro como ayuda |
| Gradientes, glass, sombras difusas | Superficies planas, bordes en tinta |
| Skeletons pulsantes | Texto de estado; la única animación es el sello |
| Etiquetas en mayúsculas espaciadas en todo | Sentence case; mayúsculas solo en botones, sellos y campos de la tarjeta |
