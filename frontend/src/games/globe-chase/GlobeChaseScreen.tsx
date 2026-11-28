import { useId, useMemo, useState } from 'react'
import { TimerPill } from '../../components/common/TimerPill'
import { GlobeMap } from '../border-hunt/Globe'
import { TRAVEL_STYLES, type MapRoute, type TravelMode } from '../border-hunt/mapGeometry'
import { countries, countryName, findCountryCode } from '../border-hunt/board'
import type { GameScreenProps } from '../types'
import './globe-chase.css'

interface Link {
  country: string
  mode: TravelMode
}
interface Route extends Link {
  next: Link[]
}
interface ChasePlayer {
  role: 'police' | 'thief' | null
  chosen: boolean
  position: string | null
  lastSeen: string | null
  caught: boolean
  progress: number | null
}
interface ChaseBoard {
  placing: boolean
  lastRevealRound: number | null
  transitRound: number | null
  transitSeat: number | null
  transitMode?: TravelMode | null
  goal: number
  goalUnit: 'countries' | 'continents'
  revealInterval: number
  players: ChasePlayer[]
  routes: Route[] | null
}

const COLORS = { police: '#77ccff', thief: '#ff8a76', seen: '#c6a1fa', mine: '#ffe08c', route: '#94e8ab' }
const routeKey = (link: Link) => `${link.country}:${link.mode}`
const addLegend = (color: string, text: string) => (
  <span key={text}>
    <i style={{ background: color }} />
    {text}
  </span>
)

function StartPicker({
  disabled,
  onSelect,
  onPlace,
}: Readonly<{
  disabled: boolean
  onSelect: (code: string | undefined) => void
  onPlace: (code: string) => void
}>) {
  const id = useId()
  const [country, setCountry] = useState('')
  const code = findCountryCode(country)
  return (
    <form
      className="gcForm"
      onSubmit={(event) => {
        event.preventDefault()
        if (code) onPlace(code)
      }}
    >
      <label htmlFor={id}>Starting country</label>
      <input
        id={id}
        list={`${id}-countries`}
        autoComplete="off"
        value={country}
        disabled={disabled}
        placeholder="Search countries"
        onChange={(event) => {
          setCountry(event.target.value)
          onSelect(findCountryCode(event.target.value))
        }}
      />
      <datalist id={`${id}-countries`}>
        {countries.map(({ code, name }) => (
          <option key={code} value={name} />
        ))}
      </datalist>
      <button type="submit" className="primary" disabled={disabled || !code}>
        Lock starting country
      </button>
    </form>
  )
}

function RoutePicker({
  routes,
  police,
  disabled,
  onPlan,
  onMove,
  onPass,
}: Readonly<{
  routes: Route[]
  police: boolean
  disabled: boolean
  onPlan: (first?: Link, second?: Link) => void
  onMove: (path: string) => void
  onPass: () => void
}>) {
  const firstId = useId()
  const secondId = useId()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const route = routes.find((link) => routeKey(link) === first)
  const sort = (links: Link[]) =>
    [...links].sort((a, b) => countryName(a.country).localeCompare(countryName(b.country)))
  const options = (links: Link[]) =>
    sort(links).map((link) => (
      <option key={routeKey(link)} value={routeKey(link)}>
        {countryName(link.country)} · {TRAVEL_STYLES[link.mode].label}
      </option>
    ))

  return (
    <form
      className="gcForm"
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled && route) onMove(second ? `${first}>${second}` : first)
      }}
    >
      <label htmlFor={firstId}>{police ? 'First stop' : 'Destination'}</label>
      <select
        id={firstId}
        value={first}
        disabled={disabled}
        onChange={(event) => {
          setFirst(event.target.value)
          setSecond('')
          onPlan(routes.find((link) => routeKey(link) === event.target.value))
        }}
      >
        <option value="">Choose a reachable country</option>
        {options(routes)}
      </select>
      {police && (
        <>
          <label htmlFor={secondId}>Second stop (optional)</label>
          <select
            id={secondId}
            value={second}
            disabled={disabled || !route?.next.length}
            onChange={(event) => {
              setSecond(event.target.value)
              onPlan(
                route,
                route?.next.find((link) => routeKey(link) === event.target.value),
              )
            }}
          >
            <option value="">Stop after one step</option>
            {options(route?.next ?? [])}
          </select>
        </>
      )}
      <p className="gcMeta">Road, ship and plane routes each cost one step.</p>
      <div className="actions">
        <button type="submit" className="primary" disabled={disabled || !route}>
          Move
        </button>
        <button type="button" disabled={disabled} onClick={onPass}>
          Pass
        </button>
      </div>
    </form>
  )
}

function mapColors(players: ChasePlayer[], ownSeat: number) {
  const colors = new Map<string, string>()
  for (const { position, lastSeen } of players) if (!position && lastSeen) colors.set(lastSeen, COLORS.seen)
  for (const { position, role } of players) if (position && role) colors.set(position, COLORS[role])
  const mine = players[ownSeat]?.position
  if (mine) colors.set(mine, COLORS.mine)
  return colors
}

export default function GlobeChaseScreen({
  view,
  seats,
  secondsLeft,
  busy,
  readOnly,
  send,
}: Readonly<GameScreenProps>) {
  const board = view.board as ChaseBoard
  const mine = board.players[view.seat]
  const [selection, setSelection] = useState<{ phase: string; code: string }>()
  const [plan, setPlan] = useState<{ phase: string; first?: Link; second?: Link }>()
  const phase = `${view.round}:${view.turn}:${board.placing}`
  const chosen = selection?.phase === phase ? selection.code : undefined
  const ended = readOnly || view.status === 'Completed'
  const left = view.eliminated.includes(view.seat)
  const canMove = !ended && !left && !mine.caught && view.turn === view.seat && !!board.routes
  const activePlan = canMove && plan?.phase === phase ? plan : undefined
  const mapRoutes = useMemo(() => {
    if (!canMove || !mine.position || !board.routes) return []
    const from = mine.position
    const available = board.routes
      .filter((link) => !activePlan?.first || routeKey(link) !== routeKey(activePlan.first))
      .map((link): MapRoute => ({ from, to: link.country, mode: link.mode }))
    if (activePlan?.first)
      available.push({ from, to: activePlan.first.country, mode: activePlan.first.mode, selected: true })
    if (activePlan?.first && activePlan.second)
      available.push({
        from: activePlan.first.country,
        to: activePlan.second.country,
        mode: activePlan.second.mode,
        selected: true,
      })
    return available
  }, [activePlan, board.routes, canMove, mine.position])
  const colors = useMemo(() => {
    const highlights = mapColors(board.players, view.seat)
    if (chosen) highlights.set(chosen, COLORS.route)
    return highlights
  }, [board.players, view.seat, chosen])

  const playerName = (index: number) =>
    seats.find((seat) => seat.seat === index)?.name ?? `Player ${index + 1}`
  const select = (code?: string) => setSelection(code ? { phase, code } : undefined)
  const lastSeenCode = board.players.find(({ lastSeen, position }) => lastSeen && !position)?.lastSeen
  const focus =
    chosen ?? (board.lastRevealRound === view.round - 1 && lastSeenCode ? lastSeenCode : mine.position)
  const disabled = busy || secondsLeft <= 0
  const goalUnit =
    board.goal === 1 ? (board.goalUnit === 'countries' ? 'country' : 'continent') : board.goalUnit

  let status = 'Match complete'
  if (!ended) {
    if (mine.caught) status = 'You were caught'
    else if (left) status = 'You left the chase'
    else if (board.placing) status = mine.chosen ? 'Starting country locked' : 'Choose your starting country'
    else status = canMove ? 'Your turn' : `${playerName(view.turn)} is moving`
  }

  return (
    <div className="bhBoard gcBoard">
      <GlobeMap
        colors={colors}
        focusCode={focus}
        routes={mapRoutes}
        label="3D globe showing Globe Chase positions"
      >
        {addLegend(COLORS.mine, 'You')}
        {addLegend(COLORS.police, 'Police')}
        {addLegend(COLORS.thief, 'Thief')}
        {addLegend(COLORS.seen, 'Last seen')}
        {addLegend(COLORS.route, 'Selected stop')}
        {Object.entries(TRAVEL_STYLES).map(([mode, { label, color }]) => (
          <span key={mode}>
            <i className={`gcLine gcLine-${mode}`} style={{ color }} />
            {label}
          </span>
        ))}
      </GlobeMap>
      <div className="bhSide">
        <div className="gcStatus">
          <span className={`gcRole gcRole-${mine.role}`}>{mine.role === 'police' ? 'Police' : 'Thief'}</span>
          {!ended && (
            <TimerPill seconds={secondsLeft} label={board.placing ? 'Setup time left' : 'Turn time left'} />
          )}
        </div>
        <h2 className="gcHeading" role="status">
          {status}
        </h2>
        <p className="gcMeta">
          Thief goal · {board.goal} {goalUnit}
        </p>
        {!board.placing && (
          <p className="gcMeta">
            Round {view.round}
            {!ended && (
              <>
                {' '}
                · Next reveal after round{' '}
                {Math.ceil(view.round / board.revealInterval) * board.revealInterval}
              </>
            )}
          </p>
        )}
        {!ended && !left && board.placing && !mine.chosen && (
          <StartPicker
            disabled={disabled}
            onSelect={select}
            onPlace={(code) => {
              select()
              send({ kind: 'place', text: code })
            }}
          />
        )}
        {canMove && board.routes && (
          <RoutePicker
            key={phase}
            routes={board.routes}
            police={mine.role === 'police'}
            disabled={disabled}
            onPlan={(first, second) => {
              setPlan({ phase, first, second })
              select((second ?? first)?.country)
            }}
            onMove={(text) => send({ kind: 'move', text })}
            onPass={() => send({ kind: 'pass' })}
          />
        )}
        {!board.placing &&
          board.transitSeat != null &&
          board.transitRound != null &&
          board.transitRound >= view.round - 1 && (
            <p className="gcMeta">
              {playerName(board.transitSeat)}{' '}
              {board.transitMode === 'ship'
                ? 'took a ship'
                : board.transitMode === 'plane'
                  ? 'took a plane'
                  : 'took transit'}{' '}
              in round {board.transitRound}.
            </p>
          )}
        <section className="bhClues" aria-label="Chase players">
          <h2>Players</h2>
          <ul className="gcPlayers">
            {board.players.map((player, index) => {
              const location = player.position ?? player.lastSeen
              let detail = player.chosen ? 'Ready' : 'Choosing a country'
              if (!board.placing || ended) {
                detail = player.position
                  ? countryName(player.position)
                  : player.lastSeen
                    ? `Last seen in ${countryName(player.lastSeen)} · round ${board.lastRevealRound}`
                    : 'Location hidden'
                if (player.caught) detail = player.position ? `Caught in ${detail}` : 'Caught'
              }
              if (view.eliminated.includes(index)) detail = 'Left the match'
              return (
                <li key={view.players[index]}>
                  <div className="gcPlayer">
                    <strong>
                      {playerName(index)}
                      {index === view.seat ? ' (you)' : ''}
                    </strong>
                    {player.role && <span className={`gcRole gcRole-${player.role}`}>{player.role}</span>}
                    {player.progress != null && (
                      <span>
                        {player.progress}/{board.goal}
                      </span>
                    )}
                  </div>
                  <div className="gcPlayerLocation">
                    <span>{detail}</span>
                    {location && (
                      <button className="ghost" type="button" onClick={() => select(location)}>
                        Show on map
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
