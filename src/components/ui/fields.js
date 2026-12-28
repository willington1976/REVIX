// Clases compartidas de formularios (presentación). Alto táctil mínimo de 48 px (56 en inspección, ver tap-56).
export const inputCls = 'w-full h-12 px-3.5 bg-surface border border-border rounded-md text-[16px] text-ink disabled:bg-page disabled:text-ink-2'
export const textareaCls = 'w-full min-h-24 px-3.5 py-3 bg-surface border border-border rounded-md text-[16px] text-ink leading-snug resize-none'
export const labelCls = 'block font-medium text-[14px] text-ink mb-1.5'
export const cardCls = 'bg-surface border border-line rounded-xl p-4'

// Ayuda del teclado del celular según el tipo de dato (ver utils/normalize.js). No fuerza nada: se normaliza al guardar.
export const typed = {
  person: { autoCapitalize: 'words', autoComplete: 'off' },
  code: { autoCapitalize: 'characters', autoComplete: 'off', autoCorrect: 'off', spellCheck: false },
  email: { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, inputMode: 'email' },
  text: { autoCapitalize: 'sentences', autoComplete: 'off' }, // texto libre y nombres de lugar o empresa
}
