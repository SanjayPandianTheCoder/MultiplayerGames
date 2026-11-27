import { useState } from 'react'
import { TimerPill } from '../../components/common/TimerPill'
import { useViewport } from '../../hooks/useViewport'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { RoundBanner } from '../shared/RoundBanner'
import { useMovePreviews } from '../shared/useMovePreviews'
import type { GameScreenProps } from '../types'
import {
  coordinate,
  FLEET,
  layoutCells,
  moveShip,
  rotateShip,
  SIZE,
  type FleetBoard,
  type ShotResult,
} from './types'
import { useAim } from './useAim'
import './fleet.css'

interface GridProps {
  title: string
  ships?: number[][]
  selected?: number
  marks?: Map<number, ShotResult>
  aim?: number | null
  fire?: boolean
  click?: (cell: number) => void
  hover?: (cell: number | null) => void
}

function Grid({ title, ships = [], selected, marks, aim, fire, click, hover }: GridProps) {
  return (
    <section className="fleetChart" aria-label={title}>
      <h3>{title}</h3>
      <div className="fleetGrid" onPointerLeave={() => hover?.(null)} onBlur={() => hover?.(null)}>
        <span />
        {Array.from({ length: SIZE }, (_, i) => (
          <small key={i}>{i + 1}</small>
        ))}
        {Array.from({ length: SIZE }, (_, row) => (
          <div className="fleetRow" key={row}>
            <small>{String.fromCharCode(65 + row)}</small>
            {Array.from({ length: SIZE }, (_, col) => {
              const cell = row * SIZE + col
              const ship = ships.findIndex((cells) => cells.includes(cell))
              const mark = marks?.get(cell)
              const label = mark ?? (ship >= 0 ? 'ship ' + (ship + 1) : fire ? 'not fired' : 'water')
              const enabled = !!click && !(fire && mark)
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={!enabled}
                  className={
                    'fleetCell ' +
                    (ship >= 0 ? 'occupied ' : '') +
                    (ship === selected ? 'selected ' : '') +
                    (mark ?? '')
                  }
                  aria-label={coordinate(cell) + ', ' + label}
                  onClick={() => click?.(cell)}
                  onPointerEnter={() => hover?.(enabled ? cell : null)}
                  onFocus={() => hover?.(enabled ? cell : null)}
                >
                  <span key={mark ?? 'water'} aria-hidden>
                    {aim === cell
                      ? '⌖'
                      : mark === 'sunk'
                        ? '✹'
                        : mark === 'hit'
                          ? '×'
                          : mark === 'miss'
                            ? '•'
                            : ship >= 0
                              ? '▪'
                              : ''}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

function Setup({ board, busy, send }: { board: FleetBoard; busy: boolean; send: GameScreenProps['send'] }) {
  const [ship, setShip] = useState(0)
  const [error, setError] = useState('')
  const locked = board.myConfirmed || busy
  function place(layout: number[] | null) {
    if (!layout) {
      setError('That ship would overlap another ship or cross the edge.')
      return
    }
    setError('')
    send({ kind: 'place', board: layout })
  }
  return (
    <>
      <h2>Place your fleet</h2>
      <p>
        {board.myConfirmed ? 'Your fleet is locked.' : 'Choose a ship, then tap its new starting cell.'}{' '}
        {board.opponentConfirmed ? 'Opponent ready.' : 'Opponent is placing ships.'}
      </p>
      <div className="actions">
        {FLEET.map((len, i) => (
          <button
            key={i}
            disabled={locked}
            aria-pressed={i === ship}
            onClick={() => {
              setShip(i)
              setError('')
            }}
          >
            Ship {i + 1} · {len}
          </button>
        ))}
      </div>
      <Grid
        title="Your fleet"
        ships={layoutCells(board.myShips)}
        selected={ship}
        click={locked ? undefined : (cell) => place(moveShip(board.myShips, ship, cell))}
      />
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={locked} onClick={() => place(rotateShip(board.myShips, ship))}>
          Rotate
        </button>
        <button
          disabled={locked}
          onClick={() => {
            setError('')
            send({ kind: 'shuffle' })
          }}
        >
          Shuffle
        </button>
        <button
          className="primary"
          disabled={locked}
          onClick={() => send({ kind: 'place', board: board.myShips }, { kind: 'confirm' })}
        >
          Confirm fleet
        </button>
      </div>
      {board.previousEnemyShips && (
        <details>
          <summary>Previous round’s enemy fleet</summary>
          <Grid title="Previous enemy positions" ships={layoutCells(board.previousEnemyShips)} />
        </details>
      )}
    </>
  )
}

function Status({ title, flags }: { title: string; flags: boolean[] }) {
  return (
    <div className="fleetStatus">
      <b>{title}</b>
      {flags.map((sunk, i) => (
        <span
          key={i}
          aria-label={'Ship ' + (i + 1) + ', length ' + FLEET[i] + (sunk ? ', sunk' : ', afloat')}
        >
          {sunk ? <del>{FLEET[i]} ✕</del> : FLEET[i]}
        </span>
      ))}
    </div>
  )
}

function Battle(props: GameScreenProps & { board: FleetBoard }) {
  const { board, view, busy, send, preview, room, readOnly } = props
  const myTurn = view.turn === view.seat
  const { isMobile } = useViewport()
  const [tab, setTab] = useState<'enemy' | 'own'>(myTurn ? 'enemy' : 'own')
  const [crosshair, setCrosshair] = useState<number | null>(null)
  const aim = useAim(preview)
  useMovePreviews(
    room,
    (event) => {
      if (event.round === view.round && event.seat === 1 - view.seat)
        setCrosshair(event.move?.kind === 'fire' ? (event.move.value ?? null) : null)
    },
    !myTurn && !readOnly,
  )
  const incoming = new Map<number, ShotResult>(board.incoming.map((s) => [s.cell, s.hit ? 'hit' : 'miss']))
  const outgoing = new Map(board.outgoing.map((s) => [s.cell, s.result]))
  const canFire = myTurn && !busy && !readOnly
  return (
    <>
      <h2>{readOnly ? 'Fleet reveal' : myTurn ? 'Your turn to fire' : 'Opponent’s turn'}</h2>
      <p>• Miss　× Hit　✹ Sunk</p>
      {isMobile && (
        <div className="actions">
          {(['enemy', 'own'] as const).map((key) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
              {key === 'enemy' ? 'Enemy waters' : 'Your fleet'}
            </button>
          ))}
        </div>
      )}
      <div className="fleetBoards">
        {(!isMobile || tab === 'enemy') && (
          <div>
            <Grid
              title="Enemy waters"
              ships={board.revealedEnemyShips ? layoutCells(board.revealedEnemyShips) : [board.enemySunk]}
              marks={outgoing}
              fire
              click={
                canFire
                  ? (cell) => {
                      aim(null)
                      send({ kind: 'fire', value: cell })
                    }
                  : undefined
              }
              hover={canFire ? aim : undefined}
            />
            <Status title="Enemy fleet" flags={board.enemyFleetStatus} />
          </div>
        )}
        {(!isMobile || tab === 'own') && (
          <div>
            <Grid title="Your fleet" ships={layoutCells(board.myShips)} marks={incoming} aim={crosshair} />
            <Status title="Your ships" flags={board.myFleetStatus} />
          </div>
        )}
      </div>
    </>
  )
}

export default function FleetScreen(props: GameScreenProps) {
  const board = props.view.board as FleetBoard
  const still = useReducedMotion()
  return (
    <section className={'panel fleetGame' + (still ? ' still' : '')}>
      <header className="gameStatus">
        <b>
          Round {props.view.round} · {props.view.scores.join(' – ')}
        </b>
        {!props.readOnly && <TimerPill seconds={props.secondsLeft} />}
      </header>
      {!still && <RoundBanner text={'Round ' + props.view.round} trigger={props.view.round} />}
      {board.phase === 'setup' && !props.readOnly ? (
        <Setup key={props.view.round} board={board} busy={props.busy} send={props.send} />
      ) : (
        <Battle
          key={props.view.round + '-' + props.view.turn + '-' + props.readOnly}
          board={board}
          {...props}
        />
      )}
    </section>
  )
}
