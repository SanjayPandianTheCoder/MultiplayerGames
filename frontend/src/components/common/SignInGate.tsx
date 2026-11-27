import { Link, useLocation } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { paths } from '../../config/routes'
import { EmptyState } from './States'

export function SignInGate({ message = 'Sign in to continue.' }: Readonly<{ message?: string }>) {
  const location = useLocation()
  return (
    <EmptyState>
      <p>{message}</p>
      <Link className="button primary" to={paths.login(location.pathname + location.search)}>
        <LogIn aria-hidden size={16} />
        Sign in
      </Link>
    </EmptyState>
  )
}
