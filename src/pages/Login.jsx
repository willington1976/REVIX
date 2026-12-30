import { useState, useEffect } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../firebase'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { Logo, ActionButton, Icon, inputCls, labelCls, FieldError, ErrorNote, typed } from '../components/ui'
import { plural } from '../utils/plural'
import { email as toEmail } from '../utils/normalize'
import { loginBlockReason } from '../lib/userAdmin'
import { vibrate, ERROR_PULSE } from '../lib/motion'

// Mismo texto exista o no el correo: el proyecto tiene protección de enumeración.
const SENT = 'Si el correo está registrado en REVIX, te llegará un enlace para crear una nueva contraseña. Revisa también la carpeta de spam.'
const BAD_EMAIL = 'Escribe un correo válido'
const OFFLINE = 'Necesitas conexión a internet para recuperar tu contraseña'
const TOO_MANY = 'Hiciste muchos intentos. Espera unos minutos'
const COOLDOWN_MS = 60_000

function ResetPassword({ email, setEmail, until, setUntil, onBack }) {
  const [emailError, setEmailError] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [now, setNow] = useState(Date.now)
  const wait = Math.max(0, Math.ceil((until - now) / 1000))

  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setNow(Date.now()), 1000)
    return () => clearTimeout(t)
  }, [wait, now])

  const done = () => { setSent(true); setNow(Date.now()); setUntil(Date.now() + COOLDOWN_MS) }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setEmailError(''); setError(''); setSent(false)
    const address = toEmail(email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setEmailError(BAD_EMAIL); return }
    if (!navigator.onLine) { setError(OFFLINE); return }
    setSending(true)
    try {
      auth.languageCode = 'es'
      await sendPasswordResetEmail(auth, address)
      done()
    } catch (err) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/user-disabled') done()
      else if (err.code === 'auth/invalid-email') setEmailError(BAD_EMAIL)
      else if (err.code === 'auth/network-request-failed') setError(OFFLINE)
      else if (err.code === 'auth/too-many-requests') setError(TOO_MANY)
      else { console.error(err); setError('No se pudo enviar el enlace. Inténtalo de nuevo.') }
    } finally { setSending(false) }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full max-w-[420px] mx-auto px-4 pt-6 pb-8 flex flex-col gap-4 lg:card lg:px-6 lg:pb-6">
      <div>
        <h1 className="font-title text-[22px] leading-tight">Recuperar contraseña</h1>
        <p className="text-[15px] text-ink-2 mt-1.5">Te enviaremos un enlace a tu correo. La nueva contraseña debe tener mínimo 10 caracteres.</p>
      </div>

      <div>
        <label htmlFor="reset-email" className={labelCls}>Correo electrónico</label>
        <div className="relative">
          <Icon name="mail" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
          <input id="reset-email" {...typed.email} type="email" autoFocus autoComplete="email" value={email}
            onChange={e => setEmail(e.target.value)} placeholder="inspector@empresa.com" className={`${inputCls} pl-11`} />
        </div>
        <FieldError>{emailError}</FieldError>
      </div>

      {sent && <p role="status" className="alert-ok px-3.5 py-2.5 text-[15px] font-medium">{SENT}</p>}
      <ErrorNote>{error}</ErrorNote>

      <ActionButton type="submit" variant="primary" size="lg" disabled={sending || wait > 0} className="mt-1">
        {sending ? 'Enviando...' : wait ? `Reenviar en ${wait} ${plural(wait, 'segundo', 'segundos')}` : 'Enviar enlace'}
      </ActionButton>
      <ActionButton variant="text" onClick={onBack}>Volver al ingreso</ActionButton>
    </form>
  )
}

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetUntil, setResetUntil] = useState(0) // aquí para que volver al ingreso no reinicie la espera

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try { await login(toEmail(email), password); navigate('/') }
    catch (err) {
      vibrate(ERROR_PULSE)
      if (err.code !== 'auth/user-disabled') setError('Correo o contraseña incorrectos')
      else {
        // Auth no dice por qué está deshabilitada: se pregunta al servidor.
        const reason = await loginBlockReason({ email: toEmail(email) }).then(r => r.reason).catch(() => null)
        setError(reason === 'org'
          ? 'Tu organización está desactivada. Contacta al administrador de la plataforma'
          : 'Tu cuenta está desactivada. Comunícate con el administrador de tu empresa.')
      }
    }
    finally { setLoading(false) }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-page">
      <div className="pt-20 pb-4 flex justify-center">
        <Logo size="lg" sub />
      </div>

      {resetting ? (
        <ResetPassword email={email} setEmail={setEmail} until={resetUntil} setUntil={setResetUntil}
          onBack={() => setResetting(false)} />
      ) : (
      <form onSubmit={handleSubmit} className="w-full max-w-[420px] mx-auto px-4 pt-6 pb-8 flex flex-col gap-4 lg:card lg:px-6 lg:pb-6">
        <div>
          <label htmlFor="login-email" className={labelCls}>Correo electrónico</label>
          <div className="relative">
            <Icon name="mail" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input id="login-email" {...typed.email} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required
              placeholder="inspector@empresa.com" className={`${inputCls} pl-11`} />
          </div>
        </div>

        <div className={error ? 'shake' : ''}>
          <label htmlFor="login-password" className={labelCls}>Contraseña</label>
          <div className="relative">
            <Icon name="lock" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input id="login-password" type={showPwd ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} required placeholder="••••••••"
              className={`${inputCls} pl-11 pr-14`} />
            <button type="button" onClick={() => setShowPwd(p => !p)}
              aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              className="absolute right-0 top-0 size-12 flex items-center justify-center text-ink-2">
              <Icon name={showPwd ? 'eyeoff' : 'eye'} size={20} />
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="shake flex items-start gap-2.5 alert-danger px-3.5 py-2.5 text-[15px] font-medium">
            <Icon name="alert" size={20} />
            <p>{error}</p>
          </div>
        )}

        <ActionButton type="submit" variant="primary" size="lg" disabled={loading} className="mt-1">
          {loading ? 'Verificando...' : 'Ingresar al sistema'}
        </ActionButton>
        <ActionButton variant="text" onClick={() => { setError(''); setResetting(true) }}>¿Olvidaste tu contraseña?</ActionButton>
      </form>
      )}
    </div>
  )
}
