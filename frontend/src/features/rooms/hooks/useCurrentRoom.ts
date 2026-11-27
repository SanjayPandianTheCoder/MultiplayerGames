import { useApiQuery } from '../../../api/hooks'
import { ENDPOINTS } from '../../../config/api'
import { useAuth } from '../../../stores/auth'
import type { CurrentRoom } from '../../../types'

/** The room the signed-in player is held in, or null. Invalidate ENDPOINTS.currentRoom to refresh it. */
export function useCurrentRoom() {
  const signedIn = useAuth((s) => s.user !== null)
  const query = useApiQuery<CurrentRoom>(signedIn ? ENDPOINTS.currentRoom : null)
  // An empty 200 body arrives as '' rather than null.
  const room = query.data && typeof query.data === 'object' ? query.data : null
  return { room, isLoading: query.isLoading }
}
