// Verificación de contraste WCAG 2.2 para los pares texto/fondo del sistema REVIX.
// Uso: node docs/design/contrast.mjs   (sin dependencias)
const T = {
  paper: '#EEE9DD', card: '#F8F4EA', tag: '#F2E4BA',
  ink: '#1D1B17', ink2: '#57514A',
  red: '#B7121F', yellow: '#F3B800', green: '#1A6B3C',
  white: '#FFFFFF', rule: '#8C8273',
};
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// [texto, fondo, uso, mínimo]  4.5 = texto normal, 3 = texto ≥24px/19px bold o componente UI
const pairs = [
  ['ink', 'paper', 'Texto principal sobre fondo', 4.5],
  ['ink', 'card', 'Texto principal sobre superficie', 4.5],
  ['ink', 'tag', 'Texto en la tarjeta de inspección', 4.5],
  ['ink2', 'paper', 'Texto secundario sobre fondo', 4.5],
  ['ink2', 'card', 'Texto secundario sobre superficie', 4.5],
  ['ink2', 'tag', 'Etiquetas de campo en la tarjeta', 4.5],
  ['white', 'red', 'Botón primario / banda roja', 4.5],
  ['red', 'paper', 'Sello VENCIDO, botón peligro', 4.5],
  ['red', 'card', 'Sello VENCIDO sobre superficie', 4.5],
  ['red', 'tag', 'Sello VENCIDO sobre la tarjeta', 4.5],
  ['green', 'paper', 'Sello CONFORME', 4.5],
  ['green', 'card', 'Sello CONFORME sobre superficie', 4.5],
  ['green', 'tag', 'Sello CONFORME sobre la tarjeta', 4.5],
  ['ink', 'yellow', 'Texto sobre amarillo señal', 4.5],
  ['white', 'green', 'Casilla CUMPLE y chulo de la placa CONFORME', 4.5],
  ['white', 'red', 'X de la placa VENCIDO y botón NO CUMPLE seleccionado (gráfico)', 3],
  ['yellow', 'ink', 'Signo "!" de la placa NOVEDAD sobre tinta (gráfico)', 3],
  ['ink', 'card', 'Texto de las placas de estado', 4.5],
  ['paper', 'ink', 'Texto sobre el visor de cámara', 4.5],
  ['green', 'yellow', 'Barra de estado: verde junto a amarillo (gráfico)', 3],
  ['red', 'yellow', 'Barra de estado: rojo junto a amarillo (gráfico)', 3],
  ['white', 'ink', 'Casilla / nav activa invertida', 4.5],
  ['rule', 'paper', 'Bordes de campos (componente UI)', 3],
  ['rule', 'card', 'Bordes de campos sobre superficie (UI)', 3],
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
