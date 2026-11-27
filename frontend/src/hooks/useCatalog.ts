import { useApiQuery } from '../api/hooks'
import { ENDPOINTS } from '../config/api'
import { TIMING } from '../config/timing'
import type { Activity, Game } from '../types'

/** Server-controlled catalog: visibility and availability are never decided on the client. */
export function useGames() {
  return useApiQuery<Game[]>(ENDPOINTS.games)
}

export function useActivity() {
  return useApiQuery<Activity>(ENDPOINTS.activity, { refetchInterval: TIMING.activityRefreshMs })
}

export function useGameName(id: string | undefined): string {
  const { data } = useGames()
  return data?.find((game) => game.id === id)?.name ?? id ?? ''
}
