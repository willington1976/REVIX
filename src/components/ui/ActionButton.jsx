import { Icon } from './Icon'

const VARIANT = {
  primary: 'bg-red text-white',
  secondary: 'border-2 border-ink text-ink',
  danger: 'border-2 border-red text-red shadow-[inset_0_0_0_2px_var(--color-card),inset_0_0_0_4px_var(--color-red)]',
  ok: 'bg-green text-white',
  no: 'border-2 border-red text-red',
  text: 'underline underline-offset-[5px] decoration-2 text-ink',
}
const SIZE = {
  md: 'min-h-14 text-[19px]',
  lg: 'min-h-16 text-[22px]',
  answer: 'min-h-[72px] text-[20px] gap-1.5 px-2',
}

// Botón con área táctil mínima de 56 px. `as` permite usarlo como enlace (Link, a).
export function ActionButton({ variant = 'secondary', size = 'md', icon, as: Tag = 'button', block = true, className = '', children, ...rest }) {
  const extra = Tag === 'button' && rest.type === undefined ? { type: 'button' } : {}
  return (
    <Tag {...extra} {...rest}
      className={`${block ? 'flex w-full' : 'inline-flex'} items-center justify-center gap-2.5 px-5 rounded-md font-cond font-bold uppercase tracking-[.03em] text-center select-none
        disabled:border-2 disabled:border-dashed disabled:border-rule disabled:text-ink-2 disabled:bg-transparent disabled:shadow-none disabled:cursor-not-allowed disabled:no-underline
        ${VARIANT[variant]} ${SIZE[size]} ${className}`}>
      {icon && <Icon name={icon} size={size === 'lg' ? 28 : 24} />}
      {children}
    </Tag>
  )
}
