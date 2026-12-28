// Sin conexión, getDocs no falla: devuelve vacío desde la caché. Eso no es "no hay datos".
export const NO_INVENTORY = 'Abre la app una vez con conexión para descargar el inventario'
export const notDownloaded = (snap) => snap.docs.length === 0 && !!snap.metadata?.fromCache
