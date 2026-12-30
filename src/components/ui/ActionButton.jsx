import { Icon } from './Icon'

const VARIANT = {
  primary: 'btn-primary',
  secondary: 'bg-surface border border-border text-ink [&:active:not(:disabled)]:bg-line',
  danger: 'bg-red text-white',                                   // solo borrar o desactivar
  ok: 'bg-green text-white',                                     // respuesta OK marcada
  fail: 'bg-red text-white',                                     // respuesta Falla marcada
  text: 'underline underline-offset-4 text-ink',
}
const SIZE = {
  md: 'min-h-12 text-[15px]',
  lg: 'min-h-14 text-[16px]',
  answer: 'min-h-14 text-[16px] gap-1.5 px-2',
}

// Botón con área táctil mínima de 48 px. `as` permite usarlo como enlace (Link, a).
export function ActionButton({ variant = 'secondary', size = 'md', icon, as: Tag = 'button', block = true, className = '', children, ...rest }) {
  const extra = Tag === 'button' && rest.type === undefined ? { type: 'button' } : {}
  return (
    <Tag {...extra} {...rest}
      className={`${block ? 'flex w-full lg:max-w-[480px] lg:mx-auto' : 'inline-flex'} items-center justify-center gap-2 px-4 py-2 rounded-md pressable font-medium leading-tight text-center select-none
        disabled:bg-line disabled:text-ink-2 disabled:border-transparent disabled:cursor-not-allowed disabled:no-underline
        ${VARIANT[variant]} ${SIZE[size]} ${className}`}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </Tag>
  )
}
