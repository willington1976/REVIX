import { OTHER } from './otherOption'
import { titleName } from './normalize'

export { titleName }

// Selector "usuario de la lista o Otro (texto libre)". Vacío = la línea sale en blanco.
export const NO_SIGNER = { choice: '', custom: '' }
export const signerName = (s) => (s?.choice === OTHER ? titleName(s.custom) : s?.choice || '')
