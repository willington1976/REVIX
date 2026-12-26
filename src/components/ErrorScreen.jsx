import { Logo, Icon, ActionButton } from './ui'

// Pantalla de error a página completa (mismo sistema visual que Splash).
export default function ErrorScreen({ title = 'Algo salió mal', message, actionLabel = 'Recargar', onAction = () => window.location.reload() }) {
  return (
    <div className="grid-bg min-h-dvh flex flex-col items-center justify-center gap-6 px-6 text-center" role="alert">
      <Logo size="lg" sub />
      <div className="bg-card border-2 border-red rounded-md p-4 w-full max-w-sm">
        <Icon name="alert" size={32} className="mx-auto text-red mb-2" />
        <p className="font-cond font-bold text-[22px] mb-1">{title}</p>
        {message && <p className="text-[16px] text-ink-2 break-words">{message}</p>}
      </div>
      <div className="w-full max-w-sm">
        <ActionButton variant="primary" icon="refresh" onClick={onAction}>{actionLabel}</ActionButton>
      </div>
    </div>
  )
}
