import { useAuth } from '../contexts/AuthContext'
import LoadingNote from '../components/LoadingNote'
import { TopBar, AppFooter } from '../components/AppShell'
import OrgEditor from '../components/OrgEditor'
import SitesManager from '../components/SitesManager'

// Solo admin: datos de SU organización y sus sedes (con zonas).
// El sector y el estado de la organización solo los cambia el superadmin.
export default function Sites() {
  const { org, orgId, refreshOrg } = useAuth()
  return (
    <div className="min-h-dvh bg-paper pb-20">
      <TopBar title="Organización y sedes" back/>
      <div className="p-4 flex flex-col gap-7">
        <section>
          <h2 className="font-cond font-bold text-[22px] leading-tight pb-1 mb-3.5 border-b-2 border-ink">Mi organización</h2>
          {org
            ? <OrgEditor key={org.id} org={org} onSaved={refreshOrg}/>
            : <LoadingNote className="text-[16px] text-ink-2" label="Cargando organización..." />}
        </section>
        <section>
          <SitesManager orgId={orgId} onChanged={refreshOrg}/>
        </section>
      </div>
      <AppFooter/>
    </div>
  )
}
