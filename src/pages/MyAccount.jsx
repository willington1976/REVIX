import { useState } from 'react'
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { useAuth } from '../contexts/AuthContext'
import { TopBar } from '../components/AppShell'
import { ActionButton, BottomNav, Icon, Num, PlatePicture, Sheet, inputCls, labelCls } from '../components/ui'
import { errorText } from '../lib/errorText'

const ROLE_CFG = {
  superadmin:{label:'Super Admin'},
  admin:     {label:'Administrador'},
  inspector: {label:'Inspector'},
}

const EyeBtn = ({show,onToggle}) => (
  <button type="button" onClick={onToggle} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
    className="absolute right-0 top-0 size-14 flex items-center justify-center text-ink">
    <Icon name={show ? 'eyeoff' : 'eye'} />
  </button>
)

export default function MyAccount() {
  const { user, profile, orgName, isSuperAdmin, logout } = useAuth()
  const cfg = ROLE_CFG[profile?.role] || ROLE_CFG.inspector

  const [cur, setCur] = useState('')
  const [nw, setNw] = useState('')
  const [conf, setConf] = useState('')
  const [showCur, setShowCur] = useState(false)
  const [showNw, setShowNw] = useState(false)
  const [showConf, setShowConf] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const [showLogout, setShowLogout] = useState(false)

  const handleChange = async () => {
    setMsg(null)
    if (!cur||!nw||!conf) { setMsg({t:'err',v:'Completa todos los campos'}); return }
    if (nw.length<10)      { setMsg({t:'err',v:'Mínimo 10 caracteres'}); return }
    if (nw!==conf)         { setMsg({t:'err',v:'Las contraseñas no coinciden'}); return }
    setSaving(true)
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, cur))
      await updatePassword(user, nw)
      setMsg({t:'ok',v:'Contraseña actualizada'})
      setCur(''); setNw(''); setConf('')
    } catch(err) {
      setMsg({t:'err', v: err.code==='auth/wrong-password'||err.code==='auth/invalid-credential'
        ? 'Contraseña actual incorrecta' : 'Error: '+errorText(err)})
    } finally { setSaving(false) }
  }

  return (
    <div className="min-h-dvh bg-paper pb-nav">
      <TopBar title="Mi cuenta"/>
      <div className="px-4 py-5 flex flex-col gap-6">

        {/* Perfil */}
        <div className="flex items-center gap-4">
          <div className="size-16 shrink-0 bg-ink text-paper flex items-center justify-center rounded-md" aria-hidden="true">
            <span className="font-cond-x font-black text-[36px] leading-none">{profile?.name?.charAt(0)?.toUpperCase()||'?'}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-cond-x font-extrabold text-[30px] leading-none break-words">{profile?.name}</p>
            <p className="text-[15px] text-ink-2 mt-1 truncate">{user?.email}</p>
            <div className="flex gap-2 flex-wrap mt-2">
              <span className="font-cond font-bold uppercase text-[14px] tracking-wide border-2 border-ink px-2 py-0.5">{cfg.label}</span>
              <span className="font-bold text-[14px] border-2 border-rule px-2 py-0.5">{isSuperAdmin ? 'Plataforma' : orgName}</span>
            </div>
          </div>
        </div>

        {/* Cambiar contraseña */}
        <section>
          <h2 className="font-cond font-bold text-[22px] leading-tight pb-1 mb-3.5 border-b-2 border-ink">Cambiar contraseña</h2>
          <div className="flex flex-col gap-3.5">
            {[
              {label:'Contraseña actual', v:cur, set:setCur, show:showCur, toggle:()=>setShowCur(p=>!p)},
              {label:'Nueva contraseña',  help:'Mínimo 10 caracteres', v:nw,  set:setNw,  show:showNw,  toggle:()=>setShowNw(p=>!p)},
              {label:'Confirmar nueva',   v:conf, set:setConf, show:showConf, toggle:()=>setShowConf(p=>!p)},
            ].map(f=>(
              <div key={f.label}>
                <label className={labelCls}>{f.label}</label>
                <div className="relative">
                  <input type={f.show?'text':'password'} value={f.v}
                    onChange={e=>f.set(e.target.value)} placeholder="••••••••"
                    className={`${inputCls} pr-14`}/>
                  <EyeBtn show={f.show} onToggle={f.toggle}/>
                </div>
                {f.help && <p className="text-[14px] text-ink-2 mt-1.5">{f.help}</p>}
              </div>
            ))}

            {msg && (
              <div role={msg.t==='ok' ? 'status' : 'alert'}
                className={`flex items-start gap-2.5 bg-card border-2 rounded-md px-3.5 py-2.5 text-[15px] font-bold ${msg.t==='ok' ? 'border-green' : 'border-red'}`}>
                {msg.t==='ok' ? <PlatePicture status="ok" className="size-5 mt-0.5" /> : <Icon name="alert" className="text-red" />}
                <p>{msg.v}</p>
              </div>
            )}

            <ActionButton variant="primary" size="lg" onClick={handleChange} disabled={saving}>
              {saving?'Actualizando...':'Actualizar contraseña'}
            </ActionButton>
          </div>
        </section>

        {/* Información del sistema */}
        <section>
          <h2 className="font-cond font-bold text-[22px] leading-tight pb-1 border-b-2 border-ink">Información del sistema</h2>
          {[
            ['Aplicación','REVIX v1.0'],
            ['Sistema','Inspección de extintores'],
            ['Organización', isSuperAdmin ? 'Plataforma' : orgName],
            ['Rol',cfg.label],
          ].map(([k,v])=>(
            <div key={k} className="flex justify-between items-center gap-4 py-3 border-b border-rule">
              <span className="text-[15px] text-ink-2">{k}</span>
              <span className="text-[16px] font-bold text-right"><Num>{v}</Num></span>
            </div>
          ))}
        </section>

        {/* Sesión */}
        <section>
          <button type="button" onClick={()=>setShowLogout(true)}
            className="flex w-[calc(100%+2rem)] -mx-4 min-h-16 items-center gap-3.5 text-left border-y-2 border-ink bg-card px-4">
            <Icon name="logout" />
            <span className="flex-1 font-bold text-[17px]">Cerrar sesión</span>
            <Icon name="right" className="text-ink-2" />
          </button>
        </section>
      </div>

      {showLogout && (
        <Sheet onClose={()=>setShowLogout(false)} title="¿Cerrar sesión?" subtitle="Confirma que deseas salir de REVIX.">
          <div className="grid grid-cols-2 gap-2.5 px-4 pt-2">
            <ActionButton variant="secondary" onClick={()=>setShowLogout(false)}>Cancelar</ActionButton>
            <ActionButton variant="primary" onClick={logout}>Salir</ActionButton>
          </div>
        </Sheet>
      )}
      <BottomNav />
    </div>
  )
}
