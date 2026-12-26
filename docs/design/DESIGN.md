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
| border | #888E97 | borde de controles |
| ink | #16181B | texto y botón primario |
| ink-2 / ink-3 | #5F656D / #6B7178 | texto secundario / terciario |
| red / red-soft | #B7121F / #FCECEE | vencido, peligro, borrar o desactivar |
| yellow / yellow-ink / yellow-soft | #F3B800 / #8A5A00 / #FFF6DB | por vencer: señal / texto / fondo |
| green / green-soft | #1A6B3C / #E9F4EE | conforme |

## Tipografía
- `font-title`: Archivo 600 (títulos y cifras grandes).
- `font-cond`: Archivo Narrow 600 con cifras tabulares (placas y seriales).
- Cuerpo: Atkinson Hyperlegible Next 400 y 500, 16 px. No hay pesos mayores de 600.
- Solo la inicial en mayúscula. Para textos que llegan en mayúsculas desde los datos se usa `sentence` (no se cambia el texto).

## Forma y componentes
- Bordes de 1 px; 2 px solo en el anillo de foco y la casilla actual del checklist.
- Radio 8 px en controles y 12 px en tarjetas y hojas. Única sombra: `shadow-bar` en barras fijas.
- Listas: filas con línea fina, sin caja por fila.
- Botones (`ActionButton`): primario en tinta, secundario blanco con borde, `danger` solo para borrar o desactivar. 48 px mínimo; en inspección 56 px (`tap-56`).
- Campos: 48 px, etiqueta encima 14/500, error rojo debajo, autocompletado de Chrome en blanco.
- Estado en listas: pictograma de 16 px + texto del color (círculo con X, cuadrado con reloj, cuadrado con chulo, triángulo con "!"). Se distinguen en grises por la forma. Placa completa (`size="md"`) solo en la ficha.
- Avisos: fondo suave del estado, texto del mismo tono, borde de 1 px.
- Marca: "REVIX" en Archivo 600, X roja. Íconos: `python docs/design/grafito/make_icons.py`.

## Contraste (`node docs/design/contrast.mjs`)
| Texto | Fondo | Uso | Ratio | Mín. | Resultado |
|---|---|---|---|---|---|
| ink #16181B | page #F4F5F6 | Texto principal sobre fondo | 16.30:1 | 4.5:1 | AA ✔ |
| ink #16181B | surface #FFFFFF | Texto principal en tarjetas, listas y barras | 17.79:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | page #F4F5F6 | Texto secundario sobre fondo | 5.39:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | surface #FFFFFF | Texto secundario en superficie | 5.88:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | line #ECEEF1 | Botón deshabilitado | 5.06:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | red-soft #FCECEE | Subtítulo de la alerta de vencidos | 5.15:1 | 4.5:1 | AA ✔ |
| ink-2 #5F656D | yellow-soft #FFF6DB | Subtítulo de la alerta por vencer | 5.45:1 | 4.5:1 | AA ✔ |
| ink-3 #6B7178 | page #F4F5F6 | Texto terciario y pestañas inactivas | 4.52:1 | 4.5:1 | AA ✔ |
| ink-3 #6B7178 | surface #FFFFFF | Navegación inactiva, etiquetas de la ficha | 4.93:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | ink #16181B | Botón primario e íconos de la PWA | 17.79:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | red #B7121F | Botón destructivo y respuesta Falla | 6.73:1 | 4.5:1 | AA ✔ |
| white #FFFFFF | green #1A6B3C | Respuesta OK marcada | 6.54:1 | 4.5:1 | AA ✔ |
| red #B7121F | surface #FFFFFF | Estado Vencido y errores de campo | 6.73:1 | 4.5:1 | AA ✔ |
| red #B7121F | page #F4F5F6 | Estado Vencido sobre fondo | 6.17:1 | 4.5:1 | AA ✔ |
| red #B7121F | red-soft #FCECEE | Aviso de error y placa Vencido | 5.89:1 | 4.5:1 | AA ✔ |
| ink #16181B | red-soft #FCECEE | Mensaje de la pantalla de error | 15.56:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | surface #FFFFFF | Estado Conforme | 6.54:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | page #F4F5F6 | Estado Conforme sobre fondo | 5.99:1 | 4.5:1 | AA ✔ |
| green #1A6B3C | green-soft #E9F4EE | Aviso de éxito y placa Conforme | 5.80:1 | 4.5:1 | AA ✔ |
| yellow-ink #8A5A00 | surface #FFFFFF | Estado Por vencer | 5.93:1 | 4.5:1 | AA ✔ |
| yellow-ink #8A5A00 | page #F4F5F6 | Estado Por vencer sobre fondo | 5.43:1 | 4.5:1 | AA ✔ |
| yellow-ink #8A5A00 | yellow-soft #FFF6DB | Avisos, modo soporte, sin conexión | 5.49:1 | 4.5:1 | AA ✔ |
| ink #16181B | yellow #F3B800 | Reloj del pictograma Por vencer (gráfico) | 9.88:1 | 3:1 | AA ✔ |
| border #888E97 | surface #FFFFFF | Borde de inputs, selects y botones secundarios | 3.30:1 | 3:1 | AA ✔ |
| border #888E97 | page #F4F5F6 | Borde de controles sobre fondo | 3.02:1 | 3:1 | AA ✔ |
| white #FFFFFF | ink #16181B | Signo "!" del pictograma Novedad (gráfico) | 17.79:1 | 3:1 | AA ✔ |

26/26 pares cumplen AA.

El borde de controles cumple el 3:1 de WCAG 1.4.11. Es el gris más claro de la familia de #8A9099 que lo logra en
ambos fondos (#8A9099 da 2,95:1 sobre page).
