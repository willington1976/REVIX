// Marca REVIX: Archivo 600 en tinta; el único acento es la X en rojo.
const SIZES = { sm: 'text-[20px]', md: 'text-[32px]', lg: 'text-[44px]' }

export function Logo({ size = 'sm', sub = false, className = '' }) {
  return (
    <span className={`inline-flex flex-col leading-none ${sub ? 'items-center' : 'items-start'} ${className}`}>
      <span aria-label="REVIX" className={`font-title leading-none text-ink ${SIZES[size]}`}>
        REVI<span aria-hidden="true" className="text-red">X</span>
      </span>
      {sub && <span className="text-ink-2 text-[14px] mt-2">Inspección de extintores</span>}
    </span>
  )
}
