// Estado (ISO 7010): se lee por la FORMA del pictograma, aunque se vea en grises.
//   ok  = cuadrado verde con chulo        due = cuadrado amarillo con reloj
//   exp = círculo rojo con X              nov = triángulo de tinta con "!"
export const PLATE_LABEL = { ok: 'Conforme', due: 'Por vencer', exp: 'Vencido', nov: 'Novedad' }

const PIC = {
  ok: (
    <>
      <rect x="1" y="1" width="22" height="22" rx="2" fill="var(--color-green)" />
      <path d="M6 12.5l4 4 8-9" fill="none" stroke="var(--color-white)" strokeWidth="3" strokeLinecap="square" />
    </>
  ),
  due: (
    <>
      <rect x="1" y="1" width="22" height="22" rx="2" fill="var(--color-yellow)" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="var(--color-ink)" strokeWidth="2.2" />
      <path d="M12 8v4l2.8 1.8" fill="none" stroke="var(--color-ink)" strokeWidth="2.2" strokeLinecap="round" />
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
      <path d="M12 2 23 22H1Z" fill="var(--color-ink)" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M12 9v6" stroke="var(--color-white)" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="12" cy="18.5" r="1.6" fill="var(--color-white)" />
    </>
  ),
}

export function PlatePicture({ status, className = 'size-4' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 block ${className}`}>{PIC[status]}</svg>
}

const TEXT = { ok: 'text-green', due: 'text-yellow-ink', exp: 'text-red', nov: 'text-ink' }
// size="md": placa completa (solo en la ficha); "sm": pictograma + texto, para listas.
const PLATE = {
  ok: 'bg-green-soft border-green', due: 'bg-yellow-soft border-yellow-ink',
  exp: 'bg-red-soft border-red', nov: 'bg-page border-border',
}

export function StatusPlate({ status, size = 'sm', label, className = '' }) {
  const box = size === 'md' ? `border rounded-md px-2.5 py-1 gap-2 text-[15px] ${PLATE[status]}` : 'gap-1.5 text-[14px]'
  return (
    <span className={`inline-flex items-center font-medium leading-tight whitespace-nowrap ${box} ${TEXT[status]} ${className}`}>
      <PlatePicture status={status} />
      {/* "OK" es sigla: no se pasa a "Ok" */}
      <span className={label === 'OK' ? '' : 'sentence'}>{label || PLATE_LABEL[status]}</span>
    </span>
  )
}
