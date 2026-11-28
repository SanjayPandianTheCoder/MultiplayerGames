import { useState, type CSSProperties } from 'react'
import { Anchor, Bot, Clock3, Dice5, Flag, Route, ScrollText } from 'lucide-react'
import type { GameScreenProps } from '../types'
import type { Move } from '../../types'
import { DiscardGoods, GoodsCost, TurnActions } from './HarborActions'
import { HarborMap } from './HarborMap'
import { goods, legalTargets, seatColors, type Chronicle, type HarborBoard, type MapAction } from './model'
import './harbor.css'

const prompts = {
  camp: [
    'Place a starting camp',
    'Choose a highlighted corner. Its neighboring land produces goods for you.',
  ],
  trail: ['Connect your camp', 'Choose a highlighted edge beside your new camp.'],
  roll: ['Roll for production', 'Matching land produces for all adjacent camps and towns.'],
  discard: ['Lighten your cargo', 'Return half your goods to the market, rounded down.'],
  storm: ['Move the storm', 'The highlighted land tiles can be blocked until the storm moves again.'],
  steal: ['Choose a rival', 'Take one random good from an adjacent rival.'],
  offer: ['Trade offer', 'Review the goods and decide whether to trade.'],
  action: ['Trade and build', 'Spend goods to grow your network.'],
  finished: ['Match complete', 'Review the final island and standings.'],
} as const

function logText(event: Chronicle, names: string[]) {
  const phrases: Record<string, string> = {
    camp: 'placed a camp',
    trail: 'built a trail',
    town: 'upgraded a town',
    ferry: 'built a ferry',
    roll: `rolled ${event.value}`,
    storm: 'moved the storm',
    steal: `took a good from ${names[event.value]}`,
    discard: `returned ${event.value} goods`,
    market: 'traded with the market',
    trade: `traded with ${names[event.value]}`,
    charter: 'bought a charter',
    grant: 'played a Supply Grant',
    works: 'played Public Works',
    beacon: 'played a Weather Beacon',
    landfall: 'made landfall for 2 points',
    deliver: `delivered a contract for ${event.value} points`,
    leave: 'left the match',
  }
  return `${names[event.seat]} ${phrases[event.kind] ?? event.kind}`
}

function Dice({ values }: Readonly<{ values: number[] }>) {
  const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
  return (
    <div
      className="harbor-dice"
      aria-label={values.length ? `Dice rolled ${values.join(' and ')}` : 'Dice ready'}
    >
      {values.length ? (
        values.map((value, i) => (
          <span key={i} aria-hidden>
            {faces[value - 1]}
          </span>
        ))
      ) : (
        <Dice5 aria-hidden />
      )}
    </div>
  )
}

function HarborRules({ board }: Readonly<{ board: HarborBoard }>) {
  return (
    <details className="harbor-rules">
      <summary>Island rules</summary>
      <ul>
        <li>
          Take turns placing a camp and trail, then repeat in reverse order. Your second camp starts with
          goods from adjacent land.
        </li>
        <li>
          Match the dice total to terrain numbers. Camps collect one good per matching tile, and towns collect
          two.
        </li>
        <li>
          Roll a seven to move the storm. Hands holding more than eight goods return half, rounded down. The
          storm blocks production and lets you take one random good from an adjacent rival.
        </li>
        <li>
          Leave one empty edge between camps. Rival buildings interrupt your routes. The longest continuous
          route of at least five segments earns two points.
        </li>
        <li>
          Market trades start at 4:1. A camp or town at either end of a harbor edge earns its listed rate. You
          can send up to two offers to rivals on your main turn.
        </li>
        {board.players.length > 4 && (
          <li>
            In this match, the player three seats ahead builds, uses the market, and can play a charter after
            the main turn.
          </li>
        )}
        {board.shoals && (
          <li>
            Ferries run along water. Switch between trails and ferries at your own camp or town. Your first
            camp on each outer island earns two extra points.
          </li>
        )}
        {board.guild && (
          <li>
            Own a town or a harbor building to deliver a Guild Fair contract. Each contract can be filled once
            across the table.
          </li>
        )}
        <li>
          Reach {board.target} points on your turn to win. If round {board.maxRounds} ends first, the top
          score wins, with tied leaders sharing the result.
        </li>
      </ul>
    </details>
  )
}

export default function HarborScreen({
  view,
  seats,
  secondsLeft,
  busy,
  readOnly,
  send,
}: Readonly<GameScreenProps>) {
  const board = view.board as HarborBoard
  const [choice, select] = useState<MapAction | null>(null)
  const names = view.players.map((_, i) => seats[i]?.name ?? `Player ${i + 1}`)
  const acting =
    !readOnly && board.phase !== 'finished' && view.turn === view.seat && !view.eliminated.includes(view.seat)
  const locked = !acting || busy || secondsLeft <= 0
  const phase = board.phase
  const scenario =
    board.shoals && board.guild
      ? 'Outer Shoals + Guild Fair'
      : board.shoals
        ? 'Outer Shoals'
        : board.guild
          ? 'Guild Fair'
          : 'Mainland'
  const [heading, description] = prompts[phase]
  const mapChoice = !acting
    ? null
    : phase === 'camp' || phase === 'trail' || phase === 'storm'
      ? phase
      : phase === 'action' && choice && board.legal[legalTargets[choice]].length
        ? choice
        : null
  const rivals = names
    .map((name, seat) => ({ name, seat }))
    .filter((rival) => rival.seat !== view.seat && !view.eliminated.includes(rival.seat))
  const submit = (move: Move) => {
    select(null)
    send(move)
  }

  return (
    <div className="harbor-game">
      <div className="harbor-table-meta">
        <span>
          <Anchor aria-hidden />
          {scenario}
        </span>
        <span>
          Round {view.round} of {board.maxRounds}
        </span>
        <span>
          <Flag aria-hidden />
          {board.target} to win
        </span>
      </div>
      <div className="harbor-roster" aria-label="Island standings">
        {names.map((name, i) => (
          <div
            key={view.players[i]}
            className={`harbor-seat${i === view.turn && phase !== 'finished' ? ' current' : ''}${view.eliminated.includes(i) ? ' left' : ''}`}
            style={{ '--seat': seatColors[i] } as CSSProperties}
          >
            <div className="harbor-seat-name">
              <span className="harbor-seat-dot" /> <b title={name}>{name}</b>
              {seats[i]?.bot && <Bot aria-label="Bot" />}
            </div>
            <div className="harbor-seat-score">
              <strong>{i === view.seat ? board.ownScore : view.scores[i]}</strong>
              <span>pts</span>
            </div>
            <small
              title={`${board.players[i].goods} goods, ${board.players[i].charters} charters, longest route ${board.players[i].routes}`}
            >
              {board.players[i].goods} goods <ScrollText aria-hidden />
              {board.players[i].charters} <Route aria-hidden />
              {board.players[i].routes}
              {board.routeLeader === i ? ' ★' : ''}
            </small>
          </div>
        ))}
      </div>
      <div className="harbor-workspace">
        <div className="harbor-map-column">
          <HarborMap
            board={board}
            choice={mapChoice}
            locked={locked}
            onPick={(kind, value) => submit({ kind, value })}
            names={names}
          />
          <section className="harbor-hand" aria-label="Your goods">
            <div>
              <strong>Your goods</strong>
              <small>{board.hand.reduce((sum, count) => sum + count, 0)} in hand</small>
            </div>
            <div className="harbor-hand-cards">
              {goods.map(({ name, icon: Icon, color }, i) => (
                <div
                  key={name}
                  className="harbor-good"
                  title={`${board.supply[i]} in market · ${board.rates[i]}:1 exchange`}
                  style={{ '--good': color } as CSSProperties}
                >
                  <Icon aria-hidden />
                  <span>{name}</span>
                  <strong>{board.hand[i]}</strong>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="harbor-console" aria-label="Match controls">
          <div className="harbor-turn-meter">
            <div>
              {phase === 'finished' ? 'Final standings' : acting ? 'Your turn' : `${names[view.turn]}’s turn`}
              {board.paired && phase === 'action' && <small>Paired turn</small>}
            </div>
            {phase !== 'finished' && (
              <span className={secondsLeft <= 10 ? 'urgent' : undefined}>
                <Clock3 aria-hidden />
                {Math.max(0, secondsLeft)}s
              </span>
            )}
          </div>
          <div className="harbor-phase" aria-live="polite">
            <div>
              <h2>{heading}</h2>
              <p>{description}</p>
            </div>
            <Dice values={board.dice} />
          </div>
          {acting && phase === 'roll' && (
            <button
              type="button"
              className="harbor-primary"
              disabled={locked}
              onClick={() => submit({ kind: 'roll' })}
            >
              <Dice5 aria-hidden />
              Roll dice
            </button>
          )}
          {acting && phase === 'discard' && <DiscardGoods board={board} locked={locked} submit={submit} />}
          {acting && phase === 'steal' && (
            <div className="harbor-control-stack">
              {board.legal.steal.map((rival) => (
                <button
                  type="button"
                  className="harbor-secondary"
                  key={rival}
                  disabled={locked}
                  onClick={() => submit({ kind: 'steal', value: rival })}
                >
                  {names[rival]}
                </button>
              ))}
            </div>
          )}
          {board.offer && (
            <div className="harbor-offer">
              <strong>
                {names[board.offer.from]} → {names[board.offer.to]}
              </strong>
              <span>
                Offers <GoodsCost values={board.offer.give} />
              </span>
              <span>
                Requests <GoodsCost values={board.offer.want} />
              </span>
              {acting && (
                <div className="harbor-offer-buttons">
                  <button
                    type="button"
                    className="harbor-secondary"
                    disabled={locked}
                    onClick={() => submit({ kind: 'decline' })}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="harbor-primary"
                    disabled={locked || !board.legal.accept}
                    onClick={() => submit({ kind: 'accept' })}
                  >
                    Accept
                  </button>
                </div>
              )}
            </div>
          )}
          {acting && phase === 'action' && (
            <TurnActions
              board={board}
              choice={mapChoice}
              locked={locked}
              rivals={rivals}
              select={select}
              submit={submit}
            />
          )}
          <div className="harbor-activity">
            <h3>Activity</h3>
            {board.log.length > 0 ? (
              <ul>
                {board.log
                  .slice(-4)
                  .reverse()
                  .map((event, i) => (
                    <li key={i}>
                      <span style={{ background: seatColors[event.seat] }} />
                      {logText(event, names)}
                    </li>
                  ))}
              </ul>
            ) : (
              <p>The first camp is ready to place.</p>
            )}
          </div>
          <HarborRules board={board} />
        </aside>
      </div>
    </div>
  )
}
