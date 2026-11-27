import { Send } from 'lucide-react'
import { useApiQuery } from '../../api/hooks'
import { Avatar } from '../../components/common/Avatar'
import { Modal } from '../../components/common/Modal'
import { PresenceBadge, isOnlineStatus } from '../../components/common/PresenceBadge'
import { EmptyState } from '../../components/common/States'
import { ENDPOINTS } from '../../config/api'
import type { Friend } from '../../types'

interface InviteFriendsDialogProps {
  open: boolean
  excluded: string[]
  onInvite: (userId: string) => unknown
  onClose: () => void
}

/** Lists friends (online first) with an invite action. */
export function InviteFriendsDialog({
  open,
  excluded,
  onInvite,
  onClose,
}: Readonly<InviteFriendsDialogProps>) {
  const { data, isLoading } = useApiQuery<Friend[]>(ENDPOINTS.friends, { enabled: open })
  const friends = (data ?? [])
    .filter((f) => f.edge.status === 'Friends' && !excluded.includes(f.player.id))
    .sort((a, b) => Number(isOnlineStatus(b.status)) - Number(isOnlineStatus(a.status)))
  return (
    <Modal open={open} title="Invite friends" onClose={onClose}>
      {!isLoading && friends.length === 0 && (
        <EmptyState>Add friends to invite them to your room.</EmptyState>
      )}
      <ul className="inviteList">
        {friends.map((friend) => (
          <li key={friend.player.id}>
            <Avatar
              name={friend.player.name}
              avatar={friend.player.avatar}
              online={isOnlineStatus(friend.status)}
            />
            <div>
              <b>{friend.player.name}</b>
              <PresenceBadge status={friend.status} />
            </div>
            <button
              type="button"
              aria-label={`Invite ${friend.player.name}`}
              onClick={() => onInvite(friend.player.id)}
            >
              <Send aria-hidden />
              Invite
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
