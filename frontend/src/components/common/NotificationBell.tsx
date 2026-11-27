import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { ENDPOINTS } from '../../config/api'
import { ROUTES } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import type { Notice } from '../../types'

export function NotificationBell() {
  const user = useAuth((s) => s.user)
  const { data } = useApiQuery<Notice[]>(ENDPOINTS.notifications, { enabled: !!user })
  const unread = data?.filter((notice) => !notice.read).length ?? 0
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'
  return (
    <Link className="iconLink" aria-label={label} to={ROUTES.notifications}>
      <Bell size={18} aria-hidden />
      {unread > 0 && <b className="badge">{unread}</b>}
    </Link>
  )
}
