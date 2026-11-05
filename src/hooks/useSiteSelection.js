import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

// Selección de sede. Con una sola sede se elige sola y el selector no se muestra.
// siteId === '' significa "todas" (solo válido en filtros).
export function useSiteSelection() {
  const { sites } = useAuth()
  const [picked, setPicked] = useState('')
  const multiple = sites.length > 1
  const siteId = sites.length === 1 ? sites[0].id : picked
  const site = sites.find(s => s.id === siteId) || null
  // Para filtros: con una sola sede (o ninguna) no se filtra, así los datos
  // sin siteId no desaparecen.
  const matches = (item) => !multiple || !siteId || item.siteId === siteId
  return { sites, multiple, siteId, site, setSiteId: setPicked, matches }
}
