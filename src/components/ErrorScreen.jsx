import { Logo, Icon, ActionButton } from './ui'

// Pantalla de error a página completa (mismo sistema visual que Splash).
export default function ErrorScreen({ title = 'Algo salió mal', message, actionLabel = 'Recargar', onAction = () => window.location.reload() }) {
  return (
    <div className="bg-page min-h-dvh flex flex-col items-center justify-center gap-6 px-6 text-center" role="alert">
      <Logo size="lg" sub />
      <div className="bg-red-soft border border-red rounded-xl p-5 w-full max-w-sm">
        <Icon name="alert" size={28} className="mx-auto text-red mb-2" />
        <p className="font-title text-[20px] leading-tight text-red mb-1">{title}</p>
        {message && <p className="text-ink break-words">{message}</p>}
      </div>
      <div className="w-full max-w-sm">
        <ActionButton variant="primary" icon="refresh" onClick={onAction}>{actionLabel}</ActionButton>
      </div>
    </div>
  )
}
