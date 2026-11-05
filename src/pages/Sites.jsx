import { useAuth } from '../contexts/AuthContext'
import { TopBar, AppFooter } from '../components/AppShell'
import OrgEditor from '../components/OrgEditor'
import SitesManager from '../components/SitesManager'
import { lbl, card } from '../lib/formStyles'

// Solo admin: datos de SU organización y sus sedes (con zonas).
// El sector y el estado de la organización solo los cambia el superadmin.
export default function Sites() {
  const { org, orgId, refreshOrg } = useAuth()
  return (
    <div style={{minHeight:'100vh', background:'#111827', paddingBottom:80}}>
      <TopBar title="Organización y sedes" back/>
      <div style={{padding:16, display:'flex', flexDirection:'column', gap:16}}>
        <div style={card}>
          <p style={{...lbl, color:'#94A3B8'}}>Mi organización</p>
          {org
            ? <OrgEditor key={org.id} org={org} onSaved={refreshOrg}/>
            : <div className="skeleton" style={{height:120, borderRadius:12}}/>}
        </div>
        <div style={card}>
          <SitesManager orgId={orgId} onChanged={refreshOrg}/>
        </div>
      </div>
      <AppFooter/>
    </div>
  )
}
