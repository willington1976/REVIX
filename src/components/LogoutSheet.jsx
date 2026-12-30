import { ActionButton, Sheet } from './ui'

// Confirmación de "Cerrar sesión" (Cuenta y menú lateral).
export default function LogoutSheet({ onCancel, onConfirm }) {
  return (
    <Sheet title="¿Cerrar sesión?" subtitle="Confirma que deseas salir de REVIX.">
      <div className="grid grid-cols-2 gap-2.5 px-4 pt-2">
        <ActionButton variant="secondary" onClick={onCancel}>Cancelar</ActionButton>
        <ActionButton variant="primary" onClick={onConfirm}>Salir</ActionButton>
      </div>
    </Sheet>
  )
}
