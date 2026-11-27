import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from 'lucide-react'
import { updateVisibility } from '../../api/admin'
import { PageHeading } from '../../components/common/PageHeading'
import { QueryState } from '../../components/common/States'
import type { Game } from '../../types'
import { adminMutation, useAdminQuery } from '../useAdmin'
import { GameEditor } from './GameEditor'
import { GameToggles } from './GameToggles'

/** Swap display order with a neighbour using the visibility endpoint. */
async function swapOrder(a: Game, b: Game): Promise<void> {
  await updateVisibility(a.id, { visible: a.visible, featured: a.featured, order: b.order })
  await updateVisibility(b.id, { visible: b.visible, featured: b.featured, order: a.order })
}

interface GameAdminCardProps {
  game: Game
  previous?: Game
  next?: Game
}

function GameAdminCard({ game, previous, next }: Readonly<GameAdminCardProps>) {
  const [editing, setEditing] = useState(false)
  const move = (neighbour: Game | undefined) => {
    if (neighbour) adminMutation(() => swapOrder(game, neighbour), 'Order updated').catch(() => undefined)
  }
  return (
    <section className="panel adminGame" aria-label={game.name}>
      <header className="row">
        <img src={game.art} alt="" className="roomThumb" />
        <div>
          <h2>{game.name}</h2>
          <small className="muted">
            Order {game.order} · {game.category}
          </small>
        </div>
        <div className="actions">
          <button
            type="button"
            className="iconButton"
            aria-label={`Move ${game.name} up`}
            disabled={!previous}
            onClick={() => move(previous)}
          >
            <ArrowUp aria-hidden />
          </button>
          <button
            type="button"
            className="iconButton"
            aria-label={`Move ${game.name} down`}
            disabled={!next}
            onClick={() => move(next)}
          >
            <ArrowDown aria-hidden />
          </button>
          <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
            {editing ? 'Close editor' : 'Edit details'}
          </button>
        </div>
      </header>
      <GameToggles game={game} />
      {editing && <GameEditor key={game.updated ?? game.id} game={game} />}
    </section>
  )
}

export default function GamesAdminPage() {
  const games = useAdminQuery<Game[]>('games')
  const list = [...(games.data ?? [])].sort((a, b) => a.order - b.order)
  return (
    <>
      <PageHeading
        label="ADMINISTRATION"
        title="Game catalog"
        sub="Hiding or disabling a game never ends matches already in progress."
      />
      <QueryState
        isLoading={games.isLoading}
        isError={games.isError}
        errorMessage="The catalog could not be loaded."
        onRetry={() => games.refetch()}
      />
      {list.map((game, index) => (
        <GameAdminCard key={game.id} game={game} previous={list[index - 1]} next={list[index + 1]} />
      ))}
    </>
  )
}
