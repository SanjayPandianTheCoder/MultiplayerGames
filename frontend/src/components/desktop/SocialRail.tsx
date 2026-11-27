import { Link } from 'react-router-dom'
import { Mail, Users } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { ENDPOINTS } from '../../config/api'
import { ROUTES, paths } from '../../config/routes'
import { useAuth } from '../../stores/auth'
import type { Friend, Notice } from '../../types'
import { Avatar } from '../common/Avatar'
import { PresenceBadge, isOnlineStatus } from '../common/PresenceBadge'

const RAIL_ITEMS = 6

function OnlineFriends({ friends }: Readonly<{ friends: Friend[] }>) {
  const online = friends.filter((f) => f.edge.status === 'Friends' && isOnlineStatus(f.status))
  if (online.length === 0) return <p className="muted small">No friends online right now.</p>
  return (
    <ul className="railList">
      {online.slice(0, RAIL_ITEMS).map((friend) => (
        <li key={friend.player.id}>
          <Avatar name={friend.player.name} avatar={friend.player.avatar} size="sm" online />
          <div>
            <b>{friend.player.name}</b>
            <PresenceBadge status={friend.status} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function Invitations({ notices }: Readonly<{ notices: Notice[] }>) {
  const invites = notices.filter((notice) => notice.room)
  if (invites.length === 0) return <p className="muted small">No pending invitations.</p>
  return (
    <ul className="railList">
      {invites.slice(0, RAIL_ITEMS).map((notice) => (
        <li key={notice.id}>
          <Mail size={16} aria-hidden />
          <div>
            <b>{notice.text}</b>
            <Link to={paths.lobbyWithCode(notice.room ?? '')}>Join {notice.room}</Link>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Optional right sidebar on wide desktop screens: online friends and invitations. */
export function SocialRail() {
  const user = useAuth((s) => s.user)
  const friends = useApiQuery<Friend[]>(ENDPOINTS.friends, { enabled: !!user })
  const notices = useApiQuery<Notice[]>(ENDPOINTS.notifications, { enabled: !!user })
  if (!user) return null
  return (
    <aside className="socialRail" aria-label="Friends and invitations">
      <section>
        <h2>
          <Users size={16} aria-hidden /> Online friends
        </h2>
        <OnlineFriends friends={friends.data ?? []} />
        <Link className="small" to={ROUTES.friends}>
          Manage friends
        </Link>
      </section>
      <section>
        <h2>
          <Mail size={16} aria-hidden /> Invitations
        </h2>
        <Invitations notices={notices.data ?? []} />
      </section>
    </aside>
  )
}
