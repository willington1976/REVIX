// Logotipo REVIX: Archivo condensada 900, X en rojo seguridad y con el trazo más largo.
const SIZES = { sm: 'text-[26px]', md: 'text-[48px]', lg: 'text-[96px]' }

export function Logo({ size = 'sm', sub = false, className = '' }) {
  return (
    <span className={`inline-flex flex-col leading-none ${sub ? 'items-center' : 'items-start'} ${className}`}>
      <span aria-label="REVIX"
        className={`font-cond-x font-black leading-[.82] text-ink inline-flex items-baseline tracking-[.005em] ${SIZES[size]}`}>
        REVI
        <span aria-hidden="true" className="inline-block text-red ml-[.05em]"
          style={{ transform: 'scale(1.03,1.1)', transformOrigin: '50% 66%' }}>X</span>
      </span>
      {sub && (
        <span className="font-cond font-bold uppercase text-ink text-[12px] tracking-[.17em] mt-3.5">
          Inspección de extintores
        </span>
      )}
    </span>
  )
}
