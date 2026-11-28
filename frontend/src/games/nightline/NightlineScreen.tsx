import { useId, useState } from 'react'
import { ArrowRight, Eye, Footprints, Shield, Ticket } from 'lucide-react'
import { TimerPill } from '../../components/common/TimerPill'
import type { GameScreenProps } from '../types'
import './nightline.css'

import { TransitMap } from './TransitMap'
import { MODES, PATROL_COLORS, encode, routeKey, ticketLabel, type Board, type Step } from './model'

function StepSelect({
  label,
  routes,
  value,
  onChange,
  disabled,
  stationName,
}: Readonly<{
  label: string
  routes: readonly Step[]
  value?: Step
  onChange: (key: string) => void
  disabled: boolean
  stationName: (id: number) => string
}>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        disabled={disabled}
        value={value ? routeKey(value) : ''}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">
          {label === 'Burst leg (optional)' ? 'Travel one leg' : 'Choose a destination'}
        </option>
        {routes.map((route) => (
          <option key={routeKey(route)} value={routeKey(route)}>
            {stationName(route.to)} · {ticketLabel(route)}
          </option>
        ))}
      </select>
    </div>
  )
}

function RoutePreview({
  origin,
  first,
  second,
  fugitive,
  stationName,
}: Readonly<{
  origin: number | undefined | null
  first: Step
  second?: Step
  fugitive: boolean
  stationName: (id: number) => string
}>) {
  const route = second ? [first, second] : [first]
  const veils = route.filter((step) => step.hidden).length
  const boosts = [
    veils > 0 ? `${veils} ${veils === 1 ? 'veil' : 'veils'}` : '',
    second ? '1 burst' : '',
  ].filter(Boolean)
  const cost = fugitive ? boosts.join(' + ') || 'No tickets used' : `1 ${MODES[first.mode]} ticket`
  return (
    <div className="nightPreview" aria-label="Route preview" aria-live="polite">
      <ol>
        {origin != null && <li>{stationName(origin)}</li>}
        {route.map((step, index) => (
          <li key={index}>
            <ArrowRight aria-hidden />
            <div>
              <strong>{stationName(step.to)}</strong>
              <span>{ticketLabel(step)}</span>
            </div>
          </li>
        ))}
      </ol>
      <p>
        <Ticket aria-hidden /> {cost}
      </p>
    </div>
  )
}

export default function NightlineScreen({
  view,
  seats,
  secondsLeft,
  busy,
  readOnly,
  send,
}: Readonly<GameScreenProps>) {
  const board = view.board as Board
  const isFugitive = view.seat === board.fugitive
  const complete = readOnly || view.status === 'Completed'
  const canMove = !complete && view.turn === view.seat && board.routes.length > 0
  const disabled = !canMove || busy || secondsLeft <= 0
  const phase = `${view.round}/${board.activePatrol}/${board.log.length}`
  const [selection, setSelection] = useState({ phase, first: '', second: '' })
  const first =
    selection.phase === phase ? board.routes.find((step) => routeKey(step) === selection.first) : undefined
  const second = first?.next.find((step) => routeKey(step) === selection.second)
  const pickFirst = (first: string) => setSelection({ phase, first, second: '' })
  const pickSecond = (second: string) => {
    if (first) setSelection({ phase, first: routeKey(first), second })
  }
  const patrol = board.patrols[board.activePatrol]
  const stationName = (id: number) => {
    const station = board.stations.find((entry) => entry.id === id)
    return station ? `${id} · ${station.name}` : String(id)
  }
  const seatName = (seat: number) => seats.find((entry) => entry.seat === seat)?.name ?? `Player ${seat + 1}`
  const firstChoices = new Set(disabled ? [] : board.routes.map((step) => step.to))
  const secondChoices = new Set(disabled ? [] : first?.next.map((step) => step.to))
  const origin = patrol?.station ?? (isFugitive ? board.fugitiveStation : null)
  const nextReveal = board.log.length < 2 ? 2 : 6 + 4 * Math.floor((board.log.length - 2) / 4)
  const lastSeen = board.lastSeen
  const legsAgo = lastSeen ? board.log.length - lastSeen.leg : 0
  const status = complete
    ? 'Chase complete'
    : canMove
      ? isFugitive
        ? 'Choose an escape route'
        : `Move patrol ${board.activePatrol + 1}`
      : patrol
        ? `${seatName(patrol.seat)} is moving patrol ${patrol.index + 1}`
        : 'The fugitive is moving'

  return (
    <div className="nightGame">
      <section className="nightStatus" aria-label="Match status">
        <div className="nightTurn">
          <span className={`nightRole ${isFugitive ? 'nightFugitive' : ''}`}>
            {isFugitive ? <Footprints aria-hidden /> : <Shield aria-hidden />}
            {isFugitive ? 'Fugitive' : 'Patrol team'}
          </span>
          <strong role="status">{status}</strong>
        </div>
        <div className="nightRound">
          <span>
            Round{' '}
            <strong>
              {view.round} / {board.targetRound}
            </strong>
          </span>
          {!complete && (
            <>
              <span>Next reveal on leg {nextReveal}</span>
              <TimerPill seconds={secondsLeft} />
            </>
          )}
        </div>
      </section>
      <TransitMap
        board={board}
        origin={origin}
        first={first}
        second={second}
        firstChoices={firstChoices}
        secondChoices={secondChoices}
        onPick={(id) => {
          const burst = first?.next.find((step) => step.to === id)
          if (burst) {
            pickSecond(routeKey(burst))
            return
          }
          const route = board.routes.find((step) => step.to === id)
          if (route) pickFirst(routeKey(route))
        }}
      />
      <div className="nightSide">
        {(isFugitive || canMove) && (
          <section className="panel nightPanel" aria-label="Turn and route">
            <h2>{canMove ? 'Plan your move' : 'Your resources'}</h2>
            {isFugitive && board.fugitiveStation != null && (
              <p className="nightMeta">
                Your station <strong>{stationName(board.fugitiveStation)}</strong>
              </p>
            )}
            {!isFugitive && patrol && (
              <p className="nightMeta">
                Patrol {patrol.index + 1} <strong>{stationName(patrol.station)}</strong>
              </p>
            )}
            <div
              className="nightTickets"
              aria-label={isFugitive ? 'Special moves remaining' : 'Active patrol tickets'}
            >
              {isFugitive ? (
                <>
                  <span>
                    <strong>{board.veils}</strong> {board.veils === 1 ? 'Veil' : 'Veils'}
                  </span>
                  <span>
                    <strong>{board.bursts}</strong> {board.bursts === 1 ? 'Burst' : 'Bursts'}
                  </span>
                </>
              ) : (
                patrol?.tickets.map((count, index) => (
                  <span key={index} className={`nightMode${index + 1}`}>
                    <strong>{count}</strong> {MODES[(index + 1) as 1 | 2 | 3]}
                  </span>
                ))
              )}
            </div>
            {canMove && (
              <form
                className="nightForm"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (first && !disabled)
                    send({
                      kind: 'travel',
                      value: board.activePatrol,
                      board: [...encode(first), ...(second ? encode(second) : [])],
                    })
                }}
              >
                <StepSelect
                  label="Travel route"
                  routes={board.routes}
                  value={first}
                  onChange={pickFirst}
                  disabled={disabled}
                  stationName={stationName}
                />
                {isFugitive && first && first.next.length > 0 && (
                  <StepSelect
                    label="Burst leg (optional)"
                    routes={first.next}
                    value={second}
                    disabled={disabled}
                    stationName={stationName}
                    onChange={pickSecond}
                  />
                )}
                {first && (
                  <RoutePreview
                    origin={origin}
                    first={first}
                    second={second}
                    fugitive={isFugitive}
                    stationName={stationName}
                  />
                )}
                <button type="submit" className="primary" disabled={disabled || !first}>
                  {second ? 'Use burst' : 'Travel'}
                </button>
              </form>
            )}
          </section>
        )}
        <section className="panel nightPanel" aria-label="Travel log">
          <h2>Travel log</h2>
          {lastSeen?.station != null && (
            <div className="nightLastCard">
              <Eye aria-hidden />
              <div>
                <strong>Last seen · {stationName(lastSeen.station)}</strong>
                <span>
                  Leg {lastSeen.leg}
                  {legsAgo > 0
                    ? ` · ${legsAgo} ${legsAgo === 1 ? 'leg' : 'legs'} ago`
                    : ' · Current sighting'}
                </span>
              </div>
            </div>
          )}
          {board.log.length === 0 ? (
            <p className="nightMeta">Travel clues appear after the first leg.</p>
          ) : (
            <ol className="nightEntries nightLog" reversed start={board.log.length}>
              {[...board.log].reverse().map((entry) => (
                <li key={entry.leg}>
                  <strong>
                    Leg {entry.leg} · {entry.ticket}
                  </strong>
                  {entry.station != null && <span>Revealed at {stationName(entry.station)}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <details className="panel nightPanel nightPatrols">
          <summary>
            All patrols <span>{board.patrols.filter((pawn) => pawn.active).length} active</span>
          </summary>
          <ul className="nightEntries">
            {board.patrols.map((pawn) => (
              <li key={pawn.index}>
                <strong>
                  <i style={{ background: PATROL_COLORS[pawn.index] }} />
                  Patrol {pawn.index + 1} · {seatName(pawn.seat)}
                </strong>
                <span>{pawn.active ? stationName(pawn.station) : 'Off duty'}</span>
                {pawn.active && (
                  <span>
                    Street {pawn.tickets[0]} · Tram {pawn.tickets[1]} · Express {pawn.tickets[2]}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  )
}
