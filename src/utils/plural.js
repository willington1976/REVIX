// Palabra según la cantidad: plural(1, 'equipo', 'equipos') -> 'equipo'
export const plural = (n, one, many) => (n === 1 ? one : many)
