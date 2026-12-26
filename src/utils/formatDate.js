// Fecha para mostrar en pantalla: dd/mm/aaaa. Solo presentación: lo guardado
// ('YYYY-MM-DD') y el PDF no cambian. Si el valor no es una fecha, se devuelve tal cual.
export function formatDate(value) {
  if (!value) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value)
}
