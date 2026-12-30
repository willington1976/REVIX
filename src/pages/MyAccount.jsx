import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { useAuth } from '../contexts/AuthContext'
import { TopBar } from '../components/AppShell'
import { ActionButton, Icon, Num, PlatePicture, Sheet, inputCls, labelCls } from '../components/ui'
import { errorText } from '../lib/errorText'
import { adminItems } from '../components/ui/navItems'
import { setVibrationEnabled, vibrationEnabled } from '../lib/motion'

const ROLE_CFG = {
  superadmin:{label:'Superadmin'},
  admin:     {label:'Administrador'},
  inspector: {label:'Inspector'},
}

const EyeBtn = ({show,onToggle}) => (
  <button type="button" onClick={onToggle} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
    className="absolute right-0 top-0 size-12 flex items-center justify-center text-ink-2">
    <Icon name={show ? 'eyeoff' : 'eye'} size={20} />
  </button>
)

function Preferences() {
  const [on, setOn] = useState(vibrationEnabled)
  const [failed, setFailed] = useState(() => !navigator.vibrate)
  return (
    <section aria-label="Preferencias">
      <h2 className="font-title text-[18px] leading-tight pb-2 border-b border-border">Preferencias</h2>
      <button type="button" role="switch" aria-checked={on} onClick={() => { setVibrationEnabled(!on); setOn(!on) }}
        className="tap flex w-full min-h-14 items-center justify-between gap-3 text-left border-b border-line mb-3.5">
        <span className="font-medium">Vibración</span>
        <span aria-hidden="true" className={`w-12 h-7 p-0.5 shrink-0 rounded-xl border flex ${on ? 'justify-end bg-ink border-ink' : 'justify-start bg-surface border-border'}`}>
          <span className={`w-[22px] h-full rounded-md ${on ? 'bg-white' : 'bg-border'}`} />
        </span>
      </button>
      <ActionButton variant="secondary" disabled={!on}
        onClick={() => { if (!navigator.vibrate?.(200)) setFailed(true) }}>Probar vibración</ActionButton>
      {failed && <p role="status" className="text-[14px] text-ink-2 mt-1.5">Este dispositivo o navegador no permite vibrar</p>}
    </section>
  )
}

export default function MyAccount() {
  const { user, profile, orgName, isSuperAdmin, readOnly, logout } = useAuth()
  const navigate = useNavigate()
  const adminLinks = adminItems(profile?.role, readOnly)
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
    <div className="min-h-dvh bg-page pb-nav">
      <TopBar title="Mi cuenta"/>
      <div className="px-4 py-5 flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:items-start">

        {/* Perfil */}
        <div className="flex items-center gap-4 lg:col-span-2">
          <div className="size-14 shrink-0 bg-surface border border-border flex items-center justify-center rounded-xl" aria-hidden="true">
            <span className="font-title text-[24px] leading-none">{profile?.name?.charAt(0)?.toUpperCase()||'?'}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-title text-[22px] leading-tight break-words">{profile?.name}</p>
            <p className="text-[15px] text-ink-2 mt-1 truncate">{user?.email}</p>
            <div className="flex gap-2 flex-wrap mt-2">
              <span className="text-[14px] font-medium border border-border rounded-md px-2 py-0.5">{cfg.label}</span>
              <span className="text-[14px] text-ink-2 border border-border rounded-md px-2 py-0.5">{isSuperAdmin ? 'Plataforma' : orgName}</span>
            </div>
          </div>
        </div>

        {adminLinks.length > 0 && (
          <section aria-label="Administración">
            <h2 className="font-title text-[18px] leading-tight pb-2 border-b border-border">Administración</h2>
            {adminLinks.map(a=>(
              <button key={a.to} type="button" onClick={()=>navigate(a.to)}
                className="tap flex w-[calc(100%+2rem)] -mx-4 lg:w-full lg:mx-0 min-h-16 px-4 items-center gap-3.5 text-left bg-surface border-b border-line">
                <Icon name={a.icon} />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium leading-tight">{a.label}</span>
                  <span className="block text-[14px] text-ink-2">{a.sub}</span>
                </span>
                <Icon name="right" size={20} className="text-ink-3" />
              </button>
            ))}
          </section>
        )}

        {/* Cambiar contraseña */}
        <section>
          <h2 className="font-title text-[18px] leading-tight pb-2 mb-3.5 border-b border-border">Cambiar contraseña</h2>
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
                className={`flex items-start gap-2.5 px-3.5 py-2.5 text-[15px] font-medium ${msg.t==='ok' ? 'alert-ok' : 'alert-danger'}`}>
                {msg.t==='ok' ? <PlatePicture status="ok" className="size-4 mt-0.5" /> : <Icon name="alert" size={20} />}
                <p>{msg.v}</p>
              </div>
            )}

            <ActionButton variant="primary" size="lg" onClick={handleChange} disabled={saving}>
              {saving?'Actualizando...':'Actualizar contraseña'}
            </ActionButton>
          </div>
        </section>

        <Preferences />

        {/* Información del sistema */}
        <section>
          <h2 className="font-title text-[18px] leading-tight pb-2 border-b border-border">Información del sistema</h2>
          {[
            ['Aplicación','REVIX v1.0'],
            ['Sistema','Inspección de extintores'],
            ['Organización', isSuperAdmin ? 'Plataforma' : orgName],
            ['Rol',cfg.label],
          ].map(([k,v])=>(
            <div key={k} className="flex justify-between items-center gap-4 py-3 border-b border-border">
              <span className="text-[15px] text-ink-2">{k}</span>
              <span className="font-medium text-right"><Num>{v}</Num></span>
            </div>
          ))}
        </section>

        {/* Sesión */}
        <section className="lg:col-span-2">
          <button type="button" onClick={()=>setShowLogout(true)}
            className="tap flex w-[calc(100%+2rem)] -mx-4 lg:w-full lg:mx-0 min-h-14 items-center gap-3.5 text-left border-y border-line bg-surface px-4">
            <Icon name="logout" />
            <span className="flex-1 font-medium">Cerrar sesión</span>
            <Icon name="right" size={20} className="text-ink-3" />
          </button>
        </section>
      </div>

      {showLogout && (
        <Sheet title="¿Cerrar sesión?" subtitle="Confirma que deseas salir de REVIX.">
          <div className="grid grid-cols-2 gap-2.5 px-4 pt-2">
            <ActionButton variant="secondary" onClick={()=>setShowLogout(false)}>Cancelar</ActionButton>
            <ActionButton variant="primary" onClick={logout}>Salir</ActionButton>
          </div>
        </Sheet>
      )}
    </div>
  )
}
