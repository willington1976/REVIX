// Placa de estado (ISO 7010): el estado se lee por la FORMA, aunque se vea en grises.
//   ok  = cuadrado verde con chulo        due = cuadrado amarillo con reloj
//   exp = círculo rojo con X              nov = triángulo de tinta con "!"
export const PLATE_LABEL = { ok: 'Conforme', due: 'Por vencer', exp: 'Vencido', nov: 'Novedad' }

const PIC = {
  ok: (
    <>
      <rect x="1" y="1" width="22" height="22" fill="var(--color-green)" />
      <path d="M6 12.5l4 4 8-9" fill="none" stroke="var(--color-white)" strokeWidth="3" strokeLinecap="square" />
    </>
  ),
  due: (
    <>
      <rect x="1.5" y="1.5" width="21" height="21" fill="var(--color-yellow)" stroke="var(--color-ink)" strokeWidth="2" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="var(--color-ink)" strokeWidth="2" />
      <path d="M12 8.6V12l2.4 1.6" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  exp: (
    <>
      <circle cx="12" cy="12" r="11" fill="var(--color-red)" />
      <path d="M8 8l8 8M16 8l-8 8" stroke="var(--color-white)" strokeWidth="3" strokeLinecap="square" />
    </>
  ),
  nov: (
    <>
      <path d="M12 2 23 21H1Z" fill="var(--color-ink)" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 9v6" stroke="var(--color-yellow)" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="12" cy="18" r="1.5" fill="var(--color-yellow)" />
    </>
  ),
}

export function PlatePicture({ status, className = 'size-5' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 block ${className}`}>{PIC[status]}</svg>
}

const SIZE = {
  sm: 'text-[14px] py-[3px] pl-[5px] pr-2.5 gap-[7px]',
  md: 'text-[21px] py-1 pl-1.5 pr-3.5 gap-2.5',
}

export function StatusPlate({ status, size = 'sm', label, className = '' }) {
  return (
    <span className={`inline-flex items-center border-2 border-ink rounded-xs bg-card text-ink font-cond font-bold uppercase tracking-[.06em] leading-none whitespace-nowrap ${SIZE[size]} ${className}`}>
      <PlatePicture status={status} className={size === 'md' ? 'size-9' : 'size-[22px]'} />
      <span>{label || PLATE_LABEL[status]}</span>
    </span>
  )
}
