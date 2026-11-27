import type { Activity, Game } from '../../types'

export const ANY = 'any'

export const SORTS = ['Featured', 'Most popular', 'Recently added', 'Shortest first', 'A–Z'] as const
export type Sort = (typeof SORTS)[number]

const SHORT_MINUTES = 3
const LONG_MINUTES = 5

export const DURATIONS = [
  { value: ANY, label: 'Any length', test: () => true },
  { value: 'short', label: `Under ${SHORT_MINUTES} min`, test: (minutes: number) => minutes < SHORT_MINUTES },
  {
    value: 'medium',
    label: `${SHORT_MINUTES}–${LONG_MINUTES} min`,
    test: (minutes: number) => minutes >= SHORT_MINUTES && minutes <= LONG_MINUTES,
  },
  { value: 'long', label: `Over ${LONG_MINUTES} min`, test: (minutes: number) => minutes > LONG_MINUTES },
] as const

export interface ExploreFilters {
  search: string
  category: string
  players: string
  duration: string
  sort: Sort
  availableOnly: boolean
}

export const DEFAULT_FILTERS: ExploreFilters = {
  search: '',
  category: ANY,
  players: ANY,
  duration: ANY,
  sort: 'Featured',
  availableOnly: false,
}

function supportsCount(game: Game, players: string): boolean {
  if (players === ANY) return true
  const count = Number(players)
  if (game.playerCounts?.length) return game.playerCounts.includes(count)
  return game.min <= count && game.max >= count
}

function matches(game: Game, filters: ExploreFilters): boolean {
  const duration = DURATIONS.find((d) => d.value === filters.duration) ?? DURATIONS[0]
  return (
    game.name.toLowerCase().includes(filters.search.trim().toLowerCase()) &&
    (filters.category === ANY || game.category === filters.category) &&
    supportsCount(game, filters.players) &&
    duration.test(game.minutes) &&
    (!filters.availableOnly || game.available)
  )
}

function comparator(sort: Sort, activity: Activity | null | undefined): (a: Game, b: Game) => number {
  const played = (game: Game) => activity?.[game.id]?.played ?? 0
  switch (sort) {
    case 'Most popular':
      return (a, b) => played(b) - played(a)
    case 'Recently added':
      return (a, b) => Date.parse(b.created) - Date.parse(a.created)
    case 'Shortest first':
      return (a, b) => a.minutes - b.minutes
    case 'A–Z':
      return (a, b) => a.name.localeCompare(b.name)
    default:
      return (a, b) => a.order - b.order
  }
}

export function applyFilters(games: Game[], filters: ExploreFilters, activity?: Activity | null): Game[] {
  return games.filter((game) => matches(game, filters)).sort(comparator(filters.sort, activity))
}

export function categoriesOf(games: Game[]): string[] {
  return [...new Set(games.map((game) => game.category))].sort((a, b) => a.localeCompare(b))
}

export function playerCountsOf(games: Game[]): number[] {
  const counts = games.flatMap((game) =>
    game.playerCounts?.length
      ? game.playerCounts
      : Array.from({ length: game.max - game.min + 1 }, (_, i) => game.min + i),
  )
  return [...new Set(counts)].sort((a, b) => a - b)
}
