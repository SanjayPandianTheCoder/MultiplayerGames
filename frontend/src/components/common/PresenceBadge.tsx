import { PRESENCE_LABEL } from '../../config/constants'
import type { PresenceStatus } from '../../types'

export function PresenceBadge({ status }: Readonly<{ status: PresenceStatus }>) {
  return (
    <span className={`presence ${status.toLowerCase()}`}>
      <i aria-hidden />
      {PRESENCE_LABEL[status]}
    </span>
  )
}

export const isOnlineStatus = (status: PresenceStatus) => status !== 'Offline'
