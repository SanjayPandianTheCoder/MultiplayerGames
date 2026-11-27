import { useApiQuery, withQuery } from '../../api/hooks'
import { GLOBAL_LEADERBOARD, endpoint } from '../../config/api'
import type { LeaderRow } from '../../types'

export const PERIODS = ['All time', 'Daily', 'Weekly', 'Monthly'] as const
export type Period = (typeof PERIODS)[number]

export function useLeaderboard(
  game: string = GLOBAL_LEADERBOARD,
  period: Period = 'All time',
  friends = false,
) {
  return useApiQuery<LeaderRow[]>(
    withQuery(endpoint.leaderboard(game), { period, friends: friends || undefined }),
  )
}
