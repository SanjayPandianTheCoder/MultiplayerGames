import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Mail } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { invalidatePaths } from '../../api/queryClient'
import { markNotificationsRead } from '../../api/social'
import { PageHeading } from '../../components/common/PageHeading'
import { SignInGate } from '../../components/common/SignInGate'
import { EmptyState, QueryState } from '../../components/common/States'
import { ENDPOINTS } from '../../config/api'
import { paths } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import type { Notice } from '../../types'
import { formatDateTime } from '../../utils/format'

function NoticeRow({ notice }: Readonly<{ notice: Notice }>) {
  return (
    <li className={notice.read ? 'panel noticeRow' : 'panel noticeRow unread'}>
      {notice.room ? <Mail aria-hidden /> : <Bell aria-hidden />}
      <div>
        <b>{notice.text}</b>
        <small className="muted">{formatDateTime(notice.time)}</small>
      </div>
      {notice.room && (
        <Link className="button primary small" to={paths.lobbyWithCode(notice.room)}>
          Join {notice.room}
        </Link>
      )}
    </li>
  )
}

function NotificationList() {
  const notices = useApiQuery<Notice[]>(ENDPOINTS.notifications)
  const unread = notices.data?.some((notice) => !notice.read) ?? false
  useEffect(() => {
    if (!unread) return
    markNotificationsRead()
      .then(() => invalidatePaths(ENDPOINTS.notifications))
      .catch(() => undefined)
  }, [unread])
  const items = notices.data ?? []
  return (
    <>
      <QueryState
        isLoading={notices.isLoading}
        isError={notices.isError}
        errorMessage="Notifications could not be loaded."
        onRetry={() => notices.refetch()}
        variant="rows"
      />
      {notices.isSuccess && items.length === 0 && (
        <EmptyState>Your invitations and updates will appear here.</EmptyState>
      )}
      <ul className="noticeList">
        {items.map((notice) => (
          <NoticeRow key={notice.id} notice={notice} />
        ))}
      </ul>
    </>
  )
}

export default function NotificationsPage() {
  const user = useAuth((s) => s.user)
  return (
    <>
      <PageHeading label="COMMUNITY" title="Notifications" />
      {user ? <NotificationList /> : <SignInGate />}
    </>
  )
}
