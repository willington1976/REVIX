import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { Logo, ActionButton, Icon, inputCls, labelCls } from '../components/ui'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try { await login(email, password); navigate('/') }
    catch (err) {
      setError(err.code === 'auth/user-disabled'
        ? 'Tu cuenta está desactivada. Comunícate con el administrador de tu empresa.'
        : 'Correo o contraseña incorrectos')
    }
    finally { setLoading(false) }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-page">
      <div className="pt-20 pb-4 flex justify-center">
        <Logo size="lg" sub />
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-[420px] mx-auto px-4 pt-6 pb-8 flex flex-col gap-4">
        <div>
          <label htmlFor="login-email" className={labelCls}>Correo electrónico</label>
          <div className="relative">
            <Icon name="mail" size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input id="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required
              placeholder="inspector@empresa.com" className={`${inputCls} pl-11`} />
          </div>
        </div>

        <div>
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
          <div role="alert" className="flex items-start gap-2.5 border border-red bg-red-soft text-red rounded-md px-3.5 py-2.5 text-[15px] font-medium">
            <Icon name="alert" size={20} />
            <p>{error}</p>
          </div>
        )}

        <ActionButton type="submit" variant="primary" size="lg" disabled={loading} className="mt-1">
          {loading ? 'Verificando...' : 'Ingresar al sistema'}
        </ActionButton>
      </form>
    </div>
  )
}
