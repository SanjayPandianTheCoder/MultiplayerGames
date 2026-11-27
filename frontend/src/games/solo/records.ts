import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { STORAGE_KEYS } from '../../config/constants'
import { safeStorage } from '../../stores/storage'
import { bestSpec } from './meta'

/** How a daily puzzle went. Stored so a finished daily shows its result instead of being replayed. */
export interface DailyEntry {
  won: boolean
  score: number
  /** Optional game-specific summary, e.g. a share grid. */
  detail?: string
}

interface SoloRecords {
  /** Personal bests keyed `${game}/${mode}`. */
  bests: Record<string, number>
  /** Daily results keyed `${game}/${date}`. */
  daily: Record<string, DailyEntry>
}

/** Daily results older than this are dropped so storage stays small. */
const DAILY_KEEP_DAYS = 120

const key = (game: string, part: string) => `${game}/${part}`

/**
 * Solo personal bests and daily results. Solo games run in the browser, so these live on this device only
 * (localStorage, with an in-memory fallback when storage is blocked).
 */
export const useSoloRecords = create<SoloRecords>()(
  persist(() => ({ bests: {}, daily: {} }), { name: STORAGE_KEYS.soloRecords, storage: safeStorage }),
)

/** Records a finished game's score and returns true when it beats the previous best for that mode. */
export function submitScore(game: string, mode: string, value: number): boolean {
  if (!Number.isFinite(value)) return false
  const better = bestSpec(game, mode)?.better ?? 'higher'
  const id = key(game, mode)
  const previous = useSoloRecords.getState().bests[id]
  const improved = previous === undefined || (better === 'higher' ? value > previous : value < previous)
  if (improved) useSoloRecords.setState((s) => ({ bests: { ...s.bests, [id]: value } }))
  return improved
}

export function saveDaily(game: string, date: string, entry: DailyEntry): void {
  const cutoff = new Date(Date.parse(date) - DAILY_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10)
  useSoloRecords.setState((s) => {
    const kept = Object.fromEntries(
      Object.entries(s.daily).filter(([id]) => (id.split('/').at(-1) ?? '') >= cutoff),
    )
    return { daily: { ...kept, [key(game, date)]: entry } }
  })
}

export function useBest(game: string, mode: string): number | undefined {
  return useSoloRecords((s) => s.bests[key(game, mode)])
}

export function useDaily(game: string, date: string): DailyEntry | undefined {
  return useSoloRecords((s) => s.daily[key(game, date)])
}

/** Consecutive days up to `date` (or the day before, if today isn't played yet) with a won daily. */
export function dailyStreak(game: string, date: string): number {
  const daily = useSoloRecords.getState().daily
  const day = new Date(`${date}T00:00:00Z`)
  if (!daily[key(game, date)]) day.setUTCDate(day.getUTCDate() - 1)
  let streak = 0
  while (daily[key(game, day.toISOString().slice(0, 10))]?.won) {
    streak++
    day.setUTCDate(day.getUTCDate() - 1)
  }
  return streak
}
