import { useState } from 'react'
import { Search } from 'lucide-react'
import { GamesGrid } from '../components/common/GameCard'
import { PageHeading } from '../components/common/PageHeading'
import { EmptyState, QueryState } from '../components/common/States'
import { Toggle } from '../components/common/Toggle'
import { useActivity, useGames } from '../hooks/useCatalog'
import type { Game } from '../types'
import {
  ANY,
  DEFAULT_FILTERS,
  DURATIONS,
  SORTS,
  applyFilters,
  categoriesOf,
  playerCountsOf,
  type ExploreFilters,
  type Sort,
} from './explore/filters'

interface FilterBarProps {
  games: Game[]
  filters: ExploreFilters
  onChange: (filters: ExploreFilters) => void
}

function FilterBar({ games, filters, onChange }: Readonly<FilterBarProps>) {
  const set = (patch: Partial<ExploreFilters>) => onChange({ ...filters, ...patch })
  return (
    <div className="filters">
      <label className="searchField">
        <Search size={16} aria-hidden />
        <input
          aria-label="Search games"
          placeholder="Search games"
          value={filters.search}
          onChange={(event) => set({ search: event.target.value })}
        />
      </label>
      <select
        aria-label="Category"
        value={filters.category}
        onChange={(event) => set({ category: event.target.value })}
      >
        <option value={ANY}>All categories</option>
        {categoriesOf(games).map((category) => (
          <option key={category}>{category}</option>
        ))}
      </select>
      <select
        aria-label="Players"
        value={filters.players}
        onChange={(event) => set({ players: event.target.value })}
      >
        <option value={ANY}>Any size</option>
        {playerCountsOf(games).map((count) => (
          <option key={count} value={count}>
            {count === 1 ? 'Single player' : `${count} players`}
          </option>
        ))}
      </select>
      <select
        aria-label="Match duration"
        value={filters.duration}
        onChange={(event) => set({ duration: event.target.value })}
      >
        {DURATIONS.map((duration) => (
          <option key={duration.value} value={duration.value}>
            {duration.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Sort"
        value={filters.sort}
        onChange={(event) => set({ sort: event.target.value as Sort })}
      >
        {SORTS.map((sort) => (
          <option key={sort}>{sort}</option>
        ))}
      </select>
      <Toggle
        label="Available now"
        checked={filters.availableOnly}
        onChange={(availableOnly) => set({ availableOnly })}
      />
    </div>
  )
}

export default function ExplorePage() {
  const games = useGames()
  const { data: activity } = useActivity()
  const [filters, setFilters] = useState<ExploreFilters>(DEFAULT_FILTERS)
  const catalog = games.data ?? []
  const visible = applyFilters(catalog, filters, activity)
  return (
    <>
      <PageHeading
        label="GAME LIBRARY"
        title="Explore games"
        sub="Every game here is configured live by the arena."
      />
      <FilterBar games={catalog} filters={filters} onChange={setFilters} />
      <QueryState
        isLoading={games.isLoading}
        isError={games.isError}
        errorMessage="The game catalog is unavailable."
        onRetry={() => games.refetch()}
        variant="cards"
      />
      {games.isSuccess && visible.length === 0 && <EmptyState>No games match your filters.</EmptyState>}
      <GamesGrid games={visible} activity={activity} />
    </>
  )
}
