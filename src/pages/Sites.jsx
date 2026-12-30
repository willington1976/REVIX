import { useAuth } from '../contexts/AuthContext'
import LoadingNote from '../components/LoadingNote'
import { TopBar, AppFooter } from '../components/AppShell'
import OrgEditor from '../components/OrgEditor'
import SitesManager from '../components/SitesManager'
import { useOnlineStatus } from '../hooks/useOnlineStatus'

// Solo admin: datos de SU organización y sus sedes (con zonas).
// El sector y el estado de la organización solo los cambia el superadmin.
export default function Sites() {
  const { org, orgStale, orgId, refreshOrg } = useAuth()
  const online = useOnlineStatus()
  return (
    <div className="min-h-dvh bg-page pb-20">
      <TopBar title="Organización y sedes" deskTitle="Organización" back/>
      <div className="p-4 flex flex-col gap-7">
        <section>
          <h2 className="font-title text-[18px] leading-tight pb-2 mb-3.5 border-b border-border">Mi organización</h2>
          {/* El formulario copia los datos al abrirse: con conexión, espera la versión del servidor. */}
          {org && !(orgStale && online)
            ? <OrgEditor key={org.id} org={org} onSaved={refreshOrg}/>
            : <LoadingNote className="text-ink-2" label="Cargando organización..." />}
        </section>
        <section>
          <SitesManager orgId={orgId} onChanged={refreshOrg}/>
        </section>
      </div>
      <AppFooter/>
    </div>
  )
}
