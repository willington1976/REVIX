import { useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { subscribe, getNeedRefresh, applyNow, shouldShowUpdate } from '../lib/pwaUpdate'
import { ActionButton, Icon } from './ui'

// Aviso de versión nueva. No recarga solo: el usuario decide cuándo, y nunca durante una inspección.
export default function UpdatePrompt() {
  const hasUpdate = useSyncExternalStore(subscribe, getNeedRefresh)
  const { pathname } = useLocation()
  if (!shouldShowUpdate(hasUpdate, pathname)) return null
  return (
    <div role="status" className="fixed inset-x-2 bottom-[76px] z-[150] border-2 border-ink bg-yellow rounded-md px-3.5 py-3 flex items-center gap-3">
      <Icon name="alert" />
      <p className="flex-1 font-bold text-[16px]">Hay una versión nueva</p>
      <ActionButton variant="primary" block={false} onClick={applyNow} className="!min-h-12 !text-[16px]">Actualizar</ActionButton>
    </div>
  )
}
