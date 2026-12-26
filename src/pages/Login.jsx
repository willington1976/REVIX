import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import { Logo, InspectionTag, ActionButton, Icon, inputCls, labelCls } from '../components/ui'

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
    <div className="min-h-dvh flex flex-col bg-paper">
      {/* Tarjeta colgada sobre la retícula de plano */}
      <div className="grid-bg relative border-b-2 border-ink pt-12 pb-8 flex justify-center overflow-hidden">
        <span aria-hidden="true" className="absolute left-1/2 -top-2.5 w-0.5 h-20 bg-ink-2 origin-top rotate-3" />
        <div className="relative w-[258px] -rotate-3 origin-[50%_22px]">
          <InspectionTag holeOnGrid>
            <div className="flex justify-center px-5 pb-5 pt-1"><Logo size="lg" sub /></div>
            <div className="h-2.5 bg-red" />
          </InspectionTag>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-[420px] mx-auto px-4 pt-6 pb-8 flex flex-col gap-4">
        <div>
          <label htmlFor="login-email" className={labelCls}>Correo electrónico</label>
          <div className="relative">
            <Icon name="mail" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2 pointer-events-none" />
            <input id="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required
              placeholder="inspector@empresa.com" className={`${inputCls} pl-12`} />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className={labelCls}>Contraseña</label>
          <div className="relative">
            <Icon name="lock" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2 pointer-events-none" />
            <input id="login-password" type={showPwd ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} required placeholder="••••••••"
              className={`${inputCls} pl-12 pr-14`} />
            <button type="button" onClick={() => setShowPwd(p => !p)}
              aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              className="absolute right-0 top-0 size-14 flex items-center justify-center text-ink">
              <Icon name={showPwd ? 'eyeoff' : 'eye'} />
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 border-2 border-red bg-card rounded-md px-3.5 py-2.5 text-[15px] font-bold">
            <Icon name="alert" className="text-red" />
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
