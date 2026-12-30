import { useState } from 'react'
import { vibrate, ERROR_PULSE } from '../../lib/motion'
import { Sheet } from './Sheet'
import { ActionButton } from './ActionButton'
import { ErrorNote } from './Field'
import { inputCls, labelCls } from './fields'
import { errorText } from '../../lib/errorText'

// Confirmación de una acción destructiva. Solo se cierra con sus botones (sin onClose en Sheet).
// requireText: confirmación reforzada; el botón se habilita al escribir ese texto.
// Si onConfirm lanza, la hoja sigue abierta con el mensaje; el padre la cierra al terminar bien.
export function ConfirmSheet({ title, confirmLabel, onConfirm, onCancel, requireText, requireLabel, variant = 'danger', children }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const locked = requireText !== undefined && typed.trim() !== requireText.trim()

  const run = async () => {
    setError(''); setBusy(true)
    try { await onConfirm() }
    catch (err) { vibrate(ERROR_PULSE); setError('Error: ' + errorText(err)) }
    finally { setBusy(false) }
  }

  return (
    <Sheet title={title}>
      <div className="px-4 pb-1 flex flex-col gap-3">
        {children}
        {requireText !== undefined && (
          <label className="block">
            <span className={labelCls}>{requireLabel || `Escribe ${requireText} para confirmar`}</span>
            <input value={typed} onChange={e => setTyped(e.target.value)} placeholder={requireText}
              autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} className={inputCls} />
          </label>
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="grid grid-cols-2 gap-3">
          <ActionButton variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</ActionButton>
          <ActionButton variant={variant} onClick={run} disabled={locked || busy}>{confirmLabel}</ActionButton>
        </div>
      </div>
    </Sheet>
  )
}
