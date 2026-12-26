import { useNavigate } from 'react-router-dom'
import { EmptyState, ActionButton } from '../components/ui'

export default function NotFound() {
  const navigate = useNavigate()
  return (
    <div className="grid-bg min-h-dvh flex items-center justify-center">
      <EmptyState
        title="Página no encontrada"
        text="La ruta que buscas no existe o fue movida."
        action={
          <ActionButton variant="primary" size="lg" block={false} onClick={() => navigate('/')} className="mt-3">
            Volver al inicio
          </ActionButton>
        }
      />
    </div>
  )
}
