import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Gamepad2, LogIn } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { ENDPOINTS } from '../../config/api'
import { titleFor } from '../../config/navigation'
import { ROUTES, paths } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import type { Pulse } from '../../types'
import { Avatar } from '../common/Avatar'
import { NotificationBell } from '../common/NotificationBell'

function AccountButton() {
  const user = useAuth((s) => s.user)
  const location = useLocation()
  if (!user) {
    return (
      <Link className="button" to={paths.login(location.pathname)}>
        <LogIn size={16} aria-hidden />
        Sign in
      </Link>
    )
  }
  return (
    <Link className="button account" to={ROUTES.profile} aria-label={`Profile: ${user.name}`}>
      <Avatar name={user.name} avatar={user.avatar} size="sm" />
      {user.name}
    </Link>
  )
}

export function TopBar() {
  const { pathname } = useLocation()
  const user = useAuth((s) => s.user)
  const { data: pulse } = useApiQuery<Pulse>(ENDPOINTS.pulse)
  return (
    <header className="topbar">
      <div className="crumb">
        <Gamepad2 size={17} aria-hidden />
        Arena
        <ChevronRight size={14} aria-hidden />
        <b>{titleFor(pathname)}</b>
      </div>
      <div className="topActions">
        <span className="online">
          <i aria-hidden />
          {pulse?.online ?? '–'} online
        </span>
        {user && <NotificationBell />}
        <AccountButton />
      </div>
    </header>
  )
}
