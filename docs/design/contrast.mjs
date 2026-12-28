// Verificación de contraste WCAG 2.2 para los pares texto/fondo del sistema Grafito neutro.
// Uso: node docs/design/contrast.mjs   (sin dependencias)
// Colores leídos de tokens.css para que la tabla no se desincronice.
const css = (await import('node:fs')).readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
const T = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// [texto, fondo, uso, mínimo]  4.5 = texto normal, 3 = gráfico o componente
const pairs = [
  ['ink', 'page', 'Texto principal sobre fondo', 4.5],
  ['ink', 'surface', 'Texto principal en tarjetas, listas y barras', 4.5],
  ['ink-2', 'page', 'Texto secundario sobre fondo', 4.5],
  ['ink-2', 'surface', 'Texto secundario en superficie', 4.5],
  ['ink-2', 'line', 'Botón deshabilitado', 4.5],
  ['ink-3', 'page', 'Texto terciario y pestañas inactivas', 4.5],
  ['ink-3', 'surface', 'Navegación inactiva, etiquetas de la ficha', 4.5],
  ['white', 'ink', 'Botón primario e íconos de la PWA', 4.5],
  ['white', 'red', 'Botón destructivo y respuesta Falla', 4.5],
  ['white', 'green', 'Respuesta OK marcada', 4.5],
  ['red', 'surface', 'Estado Vencido y errores de campo', 4.5],
  ['red', 'page', 'Estado Vencido sobre fondo', 4.5],
  ['red-ink', 'red-soft', 'Alertas de peligro e insignia Vencido', 4.5],
  ['red-num', 'red-soft', 'Cifra de la tarjeta Vencidos', 4.5],
  ['yellow-num', 'yellow-soft', 'Cifra de la tarjeta Por vencer', 4.5],
  ['green-num', 'green-soft', 'Cifra de la tarjeta Al día', 4.5],
  ['red', 'red-soft', 'Texto en rojo sobre fondo de peligro', 4.5],
  ['ink', 'red-soft', 'Mensaje de la pantalla de error', 4.5],
  ['green', 'surface', 'Estado Conforme', 4.5],
  ['green', 'page', 'Estado Conforme sobre fondo', 4.5],
  ['green-ink', 'green-soft', 'Aviso de éxito e insignia Conforme', 4.5],
  ['yellow-ink', 'surface', 'Estado Por vencer', 4.5],
  ['yellow-ink', 'page', 'Estado Por vencer sobre fondo', 4.5],
  ['yellow-ink', 'yellow-soft', 'Avisos, modo soporte, sin conexión', 4.5],
  ['ink', 'yellow', 'Reloj del pictograma Por vencer (gráfico)', 3],
  ['border', 'surface', 'Borde de inputs, selects y botones secundarios', 3],
  ['border', 'page', 'Borde de controles sobre fondo', 3],
  ['white', 'ink', 'Signo "!" del pictograma Novedad (gráfico)', 3],
];
let fails = 0;
console.log('| Texto | Fondo | Uso | Ratio | Mín. | Resultado |\n|---|---|---|---|---|---|');
for (const [f, b, use, min] of pairs) {
  const r = ratio(T[f], T[b]);
  const ok = r >= min; if (!ok) fails++;
  console.log(`| ${f} ${T[f]} | ${b} ${T[b]} | ${use} | ${r.toFixed(2)}:1 | ${min}:1 | ${ok ? 'AA ✔' : 'FALLA ✘'} |`);
}
console.log(`\n${pairs.length - fails}/${pairs.length} pares cumplen AA.`);
process.exit(fails ? 1 : 0);
