import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeading } from '../../components/common/PageHeading'
import { safeNext } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import { ForgotForm, RegisterForm, SignInForm } from './AuthForms'

type Mode = 'Sign in' | 'Create account' | 'Forgot password'

const MODES: Mode[] = ['Sign in', 'Create account', 'Forgot password']

function ModeForm({ mode, onDone }: Readonly<{ mode: Mode; onDone: () => void }>) {
  if (mode === 'Create account') return <RegisterForm onDone={onDone} />
  if (mode === 'Forgot password') return <ForgotForm />
  return <SignInForm onDone={onDone} />
}

export default function AuthPage() {
  const user = useAuth((s) => s.user)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('Sign in')
  const next = safeNext(params.get('next'))
  if (user) return <Navigate to={next} replace />
  return (
    <>
      <PageHeading
        label="PLAYER ACCOUNT"
        title={mode}
        sub="Play with friends, climb the rankings and track every match."
      />
      <section className="panel narrowPanel">
        <ModeForm mode={mode} onDone={() => navigate(next, { replace: true })} />
        <div className="actions">
          {MODES.filter((item) => item !== mode).map((item) => (
            <button type="button" className="ghost" key={item} onClick={() => setMode(item)}>
              {item}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
