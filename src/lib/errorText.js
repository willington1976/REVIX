// Texto de un error para mostrar en pantalla: sin códigos técnicos; el error completo queda en consola.
// El SDK de functions añade " [409]" al mensaje; Auth y Storage añaden " (auth/...)".
export function errorText(err) {
  if (typeof err !== 'string') console.error(err)
  const text = String(err?.message ?? err ?? '')
    .replace(/\s*\[(\d{3}|(code=)?[a-z]+([-/][a-z0-9-]+)+)\]:?/g, '')
    .replace(/\s*\([a-z-]+\/[a-z0-9-]+\)/g, '')
    .replace(/^Firebase( Storage)?:\s*/, '')
    .trim()
  // Si solo quedaba el código ("internal", "Error."), no hay nada que mostrar
  return /^([a-z-]+|Error\.?)?$/.test(text) ? 'error desconocido' : text
}
