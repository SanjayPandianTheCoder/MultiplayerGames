import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { showError } from '../../api/client'
import { useApiQuery, withQuery } from '../../api/hooks'
import { invalidatePaths } from '../../api/queryClient'
import { friendOperation, type FriendOperation } from '../../api/social'
import { Avatar } from '../../components/common/Avatar'
import { PromptDialog } from '../../components/common/Dialogs'
import { PageHeading } from '../../components/common/PageHeading'
import { PresenceBadge, isOnlineStatus } from '../../components/common/PresenceBadge'
import { SignInGate } from '../../components/common/SignInGate'
import { EmptyState, Skeleton } from '../../components/common/States'
import { ENDPOINTS } from '../../config/api'
import { LIMITS } from '../../config/timing'
import { useAuth } from '../../stores/auth'
import type { Friend, PublicUser } from '../../types'

const OPERATION_LABEL: Record<FriendOperation, string> = {
  request: 'Add friend',
  accept: 'Accept',
  reject: 'Decline',
  cancel: 'Cancel request',
  remove: 'Remove',
  block: 'Block',
  unblock: 'Unblock',
  invite: 'Invite to room',
  report: 'Report',
}

const SUCCESS_MESSAGE: Partial<Record<FriendOperation, string>> = {
  request: 'Friend request sent',
  accept: 'Friend added',
  invite: 'Invitation sent',
  report: 'Report sent to moderators',
}

const PRIMARY_OPERATIONS = new Set<FriendOperation>(['accept', 'request', 'invite'])

interface Grouped {
  incoming: Friend[]
  outgoing: Friend[]
  online: Friend[]
  offline: Friend[]
  blocked: Friend[]
}

function group(list: Friend[], me: string): Grouped {
  const friends = list.filter((f) => f.edge.status === 'Friends')
  const pending = list.filter((f) => f.edge.status === 'Pending')
  return {
    incoming: pending.filter((f) => f.edge.to === me),
    outgoing: pending.filter((f) => f.edge.from === me),
    online: friends.filter((f) => isOnlineStatus(f.status)),
    offline: friends.filter((f) => !isOnlineStatus(f.status)),
    blocked: list.filter((f) => f.edge.status === 'Blocked'),
  }
}

function useFriendActions(room: string | null) {
  const [reporting, setReporting] = useState<PublicUser | null>(null)
  const run = async (op: FriendOperation, user: string, message?: string) => {
    try {
      await friendOperation(op, { user, room: room ?? undefined, message })
      await invalidatePaths(ENDPOINTS.friends, ENDPOINTS.userSearch)
      toast.success(SUCCESS_MESSAGE[op] ?? 'Updated')
    } catch (error) {
      showError(error)
    }
  }
  const act = (op: FriendOperation, player: PublicUser) => {
    if (op === 'report') {
      setReporting(player)
      return
    }
    run(op, player.id).catch(showError)
  }
  const report = (reason: string) => {
    if (reporting) run('report', reporting.id, reason).catch(showError)
  }
  return { act, report, reporting, closeReport: () => setReporting(null) }
}

interface PlayerRowProps {
  player: PublicUser
  status?: Friend['status']
  operations: FriendOperation[]
  onAct: (op: FriendOperation, player: PublicUser) => void
}

function PlayerRow({ player, status, operations, onAct }: Readonly<PlayerRowProps>) {
  return (
    <li className="panel friendRow">
      <Avatar
        name={player.name}
        avatar={player.avatar}
        online={status ? isOnlineStatus(status) : undefined}
      />
      <div>
        <b>{player.name}</b>
        <small className="muted">@{player.username}</small>
        {status && <PresenceBadge status={status} />}
      </div>
      <div className="actions">
        {operations.map((op) => (
          <button
            type="button"
            key={op}
            className={PRIMARY_OPERATIONS.has(op) ? 'primary small' : 'small'}
            aria-label={`${OPERATION_LABEL[op]} ${player.name}`}
            onClick={() => onAct(op, player)}
          >
            {OPERATION_LABEL[op]}
          </button>
        ))}
      </div>
    </li>
  )
}

interface SectionProps {
  title: string
  items: Friend[]
  operations: (friend: Friend) => FriendOperation[]
  onAct: (op: FriendOperation, player: PublicUser) => void
}

function FriendSection({ title, items, operations, onAct }: Readonly<SectionProps>) {
  if (items.length === 0) return null
  return (
    <section aria-label={title}>
      <h2 className="subheading">
        {title} <small className="muted">{items.length}</small>
      </h2>
      <ul className="friendList">
        {items.map((friend) => (
          <PlayerRow
            key={friend.player.id}
            player={friend.player}
            status={friend.edge.status === 'Friends' ? friend.status : undefined}
            operations={operations(friend)}
            onAct={onAct}
          />
        ))}
      </ul>
    </section>
  )
}

function PlayerSearch({ onAct }: Readonly<{ onAct: (op: FriendOperation, player: PublicUser) => void }>) {
  const [term, setTerm] = useState('')
  const query = term.trim()
  const enabled = query.length >= LIMITS.searchMin
  const results = useApiQuery<PublicUser[]>(withQuery(ENDPOINTS.userSearch, { q: query }), { enabled })
  return (
    <section className="panel" aria-label="Find players">
      <label className="searchField">
        <Search size={16} aria-hidden />
        <input
          aria-label="Search username"
          placeholder="Search by username"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      </label>
      {enabled && results.isSuccess && (results.data ?? []).length === 0 && (
        <p className="muted">No players found.</p>
      )}
      <ul className="friendList">
        {(enabled ? (results.data ?? []) : []).map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            operations={['request', 'block', 'report']}
            onAct={onAct}
          />
        ))}
      </ul>
    </section>
  )
}

function friendOperations(room: string | null) {
  return (): FriendOperation[] => {
    const base: FriendOperation[] = ['remove', 'block']
    return room ? ['invite', ...base] : base
  }
}

function FriendsContent({ me }: Readonly<{ me: string }>) {
  const [params] = useSearchParams()
  const room = params.get('room')
  const { act, report, reporting, closeReport } = useFriendActions(room)
  const friends = useApiQuery<Friend[]>(ENDPOINTS.friends)
  const groups = group(friends.data ?? [], me)
  const total = (friends.data ?? []).length
  return (
    <>
      {room && <p className="notice">Choose a friend to invite to room {room}.</p>}
      <PlayerSearch onAct={act} />
      {friends.isLoading && <Skeleton variant="rows" />}
      {friends.isSuccess && total === 0 && (
        <EmptyState>Search for a username to add your first friend.</EmptyState>
      )}
      <FriendSection
        title="Requests"
        items={groups.incoming}
        operations={() => ['accept', 'reject']}
        onAct={act}
      />
      <FriendSection title="Online" items={groups.online} operations={friendOperations(room)} onAct={act} />
      <FriendSection title="Offline" items={groups.offline} operations={friendOperations(room)} onAct={act} />
      <FriendSection
        title="Sent requests"
        items={groups.outgoing}
        operations={() => ['cancel']}
        onAct={act}
      />
      <FriendSection title="Blocked" items={groups.blocked} operations={() => ['unblock']} onAct={act} />
      <PromptDialog
        open={reporting !== null}
        title={`Report ${reporting?.name ?? 'player'}`}
        label="What happened?"
        submitLabel="Send report"
        maxLength={LIMITS.reportLength}
        onSubmit={report}
        onClose={closeReport}
      />
    </>
  )
}

export default function FriendsPage() {
  const user = useAuth((s) => s.user)
  return (
    <>
      <PageHeading
        label="COMMUNITY"
        title="Friends"
        sub="Add players, see who is online and invite them to your room."
      />
      {user ? <FriendsContent me={user.id} /> : <SignInGate message="Sign in to manage friends." />}
    </>
  )
}
