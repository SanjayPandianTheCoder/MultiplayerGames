import { useState } from 'react'
import {
  ArrowLeftRight,
  Building2,
  CircleCheck,
  House,
  Minus,
  Plus,
  Route,
  ScrollText,
  Ship,
} from 'lucide-react'
import type { Move } from '../../types'
import {
  charters,
  costs,
  emptyGoods,
  formatGoods,
  goods,
  legalTargets,
  total,
  type HarborBoard,
  type MapAction,
} from './model'

export function GoodsCost({ values }: Readonly<{ values: number[] }>) {
  return (
    <span className="harbor-cost" aria-label={formatGoods(values)}>
      {goods.map(
        ({ name, icon: Icon, color }, i) =>
          values[i] > 0 && (
            <span key={name} title={`${values[i]} ${name}`}>
              <Icon style={{ color }} aria-hidden />
              {values[i]}
            </span>
          ),
      )}
    </span>
  )
}

export function GoodsPicker({
  label,
  values,
  maximum,
  onChange,
  locked,
}: Readonly<{
  label: string
  values: number[]
  maximum: number[]
  onChange: (next: number[]) => void
  locked: boolean
}>) {
  const set = (index: number, offset: number) =>
    onChange(values.map((value, i) => (i === index ? value + offset : value)))
  return (
    <fieldset className="harbor-goods-picker" disabled={locked}>
      <legend>{label}</legend>
      {goods.map(({ name, icon: Icon, color }, i) => (
        <div key={name}>
          <span>
            <Icon style={{ color }} aria-hidden />
            {name}
          </span>
          <button
            type="button"
            aria-label={`${label}: less ${name.toLowerCase()}`}
            disabled={!values[i]}
            onClick={() => set(i, -1)}
          >
            <Minus aria-hidden />
          </button>
          <output aria-label={`${label}: ${name.toLowerCase()}`}>{values[i]}</output>
          <button
            type="button"
            aria-label={`${label}: more ${name.toLowerCase()}`}
            disabled={values[i] >= maximum[i]}
            onClick={() => set(i, 1)}
          >
            <Plus aria-hidden />
          </button>
        </div>
      ))}
    </fieldset>
  )
}

export function DiscardGoods({
  board,
  locked,
  submit,
}: Readonly<{ board: HarborBoard; locked: boolean; submit: (move: Move) => void }>) {
  const [selected, setSelected] = useState(emptyGoods)
  const count = total(selected)
  const max = board.hand.map((held, i) =>
    Math.min(held, selected[i] + Math.max(0, board.legal.discard - count)),
  )
  return (
    <div className="harbor-control-stack">
      <GoodsPicker
        label="Return to market"
        values={selected}
        maximum={max}
        onChange={setSelected}
        locked={locked}
      />
      <button
        type="button"
        className="harbor-primary"
        disabled={locked || count !== board.legal.discard}
        onClick={() => submit({ kind: 'discard', board: selected })}
      >
        Discard {count} of {board.legal.discard}
      </button>
    </div>
  )
}

function MarketTrade({
  board,
  locked,
  submit,
}: Readonly<{ board: HarborBoard; locked: boolean; submit: (move: Move) => void }>) {
  const [give, setGive] = useState(0)
  const [want, setWant] = useState(1)
  return (
    <div className="harbor-control-stack">
      <div className="harbor-exchange">
        <label>
          Give
          <select value={give} onChange={(event) => setGive(Number(event.target.value))} disabled={locked}>
            {goods.map(({ name }, i) => (
              <option key={name} value={i}>
                {board.rates[i]} {name.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <ArrowLeftRight aria-hidden />
        <label>
          Receive
          <select value={want} onChange={(event) => setWant(Number(event.target.value))} disabled={locked}>
            {goods.map(({ name }, i) => (
              <option key={name} value={i} disabled={board.supply[i] < 1}>
                1 {name.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="button"
        className="harbor-secondary"
        disabled={locked || give === want || board.hand[give] < board.rates[give] || !board.supply[want]}
        onClick={() => submit({ kind: 'market', value: give, board: [want] })}
      >
        Exchange with market
      </button>
    </div>
  )
}

function PlayerTrade({
  board,
  rivals,
  locked,
  submit,
}: Readonly<{
  board: HarborBoard
  rivals: { seat: number; name: string }[]
  locked: boolean
  submit: (move: Move) => void
}>) {
  const [target, setTarget] = useState(rivals[0]?.seat ?? -1)
  const [give, setGive] = useState(emptyGoods)
  const [want, setWant] = useState(emptyGoods)
  const valid =
    rivals.some((rival) => rival.seat === target) &&
    total(give) > 0 &&
    total(want) > 0 &&
    give.every((amount, i) => amount <= board.hand[i] && (amount === 0 || want[i] === 0))
  const giveMax = board.hand.map((held, i) => (want[i] ? 0 : Math.min(held, give[i] + 8 - total(give))))
  const wantMax = give.map((amount, i) => (amount ? 0 : want[i] + 8 - total(want)))
  return (
    <details className="harbor-player-trade">
      <summary>
        Offer a player trade <small>{board.offersLeft} left</small>
      </summary>
      <div className="harbor-control-stack">
        <label>
          Trade with
          <select
            value={target}
            onChange={(event) => setTarget(Number(event.target.value))}
            disabled={locked}
          >
            {rivals.map((rival) => (
              <option key={rival.seat} value={rival.seat}>
                {rival.name}
              </option>
            ))}
          </select>
        </label>
        <GoodsPicker label="You offer" values={give} maximum={giveMax} onChange={setGive} locked={locked} />
        <GoodsPicker label="You request" values={want} maximum={wantMax} onChange={setWant} locked={locked} />
        <button
          type="button"
          className="harbor-secondary"
          disabled={locked || !valid}
          onClick={() => submit({ kind: 'offer', value: target, board: [...give, ...want] })}
        >
          Send offer
        </button>
      </div>
    </details>
  )
}

const builds = [
  { kind: 'trail', title: 'Trail', Icon: Route, description: 'Extend across land' },
  { kind: 'camp', title: 'Camp', Icon: House, description: 'Collect goods · 1 point' },
  { kind: 'town', title: 'Town', Icon: Building2, description: 'Double production · 2 points' },
  { kind: 'ferry', title: 'Ferry', Icon: Ship, description: 'Extend across water' },
] as const

type Panel = 'Build' | 'Trade' | 'Charters' | 'Contracts'

interface ActionsProps {
  board: HarborBoard
  choice: MapAction | null
  locked: boolean
  rivals: { seat: number; name: string }[]
  select: (action: MapAction | null) => void
  submit: (move: Move) => void
}

export function TurnActions({ board, choice, locked, rivals, select, submit }: Readonly<ActionsProps>) {
  const [tab, setTab] = useState<Panel>('Build')
  const [grant, setGrant] = useState<number[]>([])
  const tabs: Panel[] = board.guild
    ? ['Build', 'Trade', 'Charters', 'Contracts']
    : ['Build', 'Trade', 'Charters']
  const hasGrant = board.legal.charters.includes(0)
  const picked = grant.filter((i) => board.supply[i] > 0)

  return (
    <>
      <nav className="harbor-action-tabs" aria-label="Turn actions">
        {tabs.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === tab}
            onClick={() => {
              setTab(name)
              select(null)
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      {tab === 'Build' && (
        <div className="harbor-builds">
          {builds
            .filter((build) => build.kind !== 'ferry' || board.shoals)
            .map(({ kind, title, description, Icon }) => (
              <button
                type="button"
                key={kind}
                className="harbor-action-row"
                aria-pressed={choice === kind}
                aria-label={`Build ${title.toLowerCase()}`}
                disabled={locked || !board.legal[legalTargets[kind]].length}
                onClick={() => select(choice === kind ? null : kind)}
              >
                <Icon aria-hidden />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                {board.freeRoutes > 0 && (kind === 'trail' || kind === 'ferry') ? (
                  <small>Free</small>
                ) : (
                  <GoodsCost values={costs[kind]} />
                )}
              </button>
            ))}
          {choice && (
            <p className="harbor-action-hint" role="status">
              Choose a highlighted {choice === 'trail' || choice === 'ferry' ? 'edge' : 'site'} on the map.
            </p>
          )}
          {board.freeRoutes > 0 && (
            <p className="harbor-action-hint">
              {board.freeRoutes} free {board.freeRoutes === 1 ? 'route' : 'routes'} remaining
            </p>
          )}
        </div>
      )}
      {tab === 'Trade' && (
        <div className="harbor-control-stack">
          <MarketTrade board={board} locked={locked} submit={submit} />
          {board.paired ? (
            <small>Paired turns use the market.</small>
          ) : (
            board.offersLeft > 0 && (
              <PlayerTrade board={board} rivals={rivals} locked={locked} submit={submit} />
            )
          )}
        </div>
      )}
      {tab === 'Charters' && (
        <div className="harbor-control-stack">
          <button
            type="button"
            className="harbor-action-row"
            disabled={locked || !board.legal.buy}
            onClick={() => submit({ kind: 'charter' })}
          >
            <ScrollText aria-hidden />
            <span>
              <strong>Buy charter</strong>
              <small>{board.chartersLeft} left in deck</small>
            </span>
            <GoodsCost values={costs.charter} />
          </button>
          {[...new Set(board.charters)].map((id) => {
            const card = charters[id]
            const count = board.charters.filter((kind) => kind === id).length
            return (
              <div key={id} className="harbor-charter">
                <strong>
                  {card.name} <small>×{count}</small>
                </strong>
                <small>{card.rule}</small>
                {card.kind === 'works' && (
                  <button
                    type="button"
                    className="harbor-secondary"
                    disabled={locked || !board.legal.charters.includes(id)}
                    onClick={() => submit({ kind: 'works' })}
                  >
                    Play
                  </button>
                )}
                {card.kind === 'beacon' && (
                  <button
                    type="button"
                    className="harbor-secondary"
                    aria-pressed={choice === 'beacon'}
                    disabled={locked || !board.legal.beacon.length}
                    onClick={() => select(choice === 'beacon' ? null : 'beacon')}
                  >
                    {choice === 'beacon' ? 'Choose a highlighted tile' : 'Place beacon'}
                  </button>
                )}
                {card.kind === 'grant' && hasGrant && (
                  <>
                    <div className="harbor-grant-goods">
                      {goods.map(({ name, icon: Icon }, i) => (
                        <button
                          key={name}
                          type="button"
                          title={name}
                          aria-label={name}
                          aria-pressed={picked.includes(i)}
                          disabled={
                            locked || !board.supply[i] || (picked.length === 2 && !picked.includes(i))
                          }
                          onClick={() =>
                            setGrant(
                              picked.includes(i) ? picked.filter((value) => value !== i) : [...picked, i],
                            )
                          }
                        >
                          <Icon aria-hidden />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="harbor-secondary"
                      disabled={locked || picked.length !== 2}
                      onClick={() => {
                        submit({ kind: 'grant', board: picked })
                        setGrant([])
                      }}
                    >
                      Take goods
                    </button>
                  </>
                )}
              </div>
            )
          })}
          {board.charters.length > 0 && (
            <small>Play one older charter per action phase. Deeds score automatically.</small>
          )}
        </div>
      )}
      {tab === 'Contracts' && (
        <div className="harbor-control-stack">
          <small>A town or harbor camp lets you deliver one-off contracts.</small>
          {board.contracts.map((contract, i) => (
            <button
              type="button"
              key={i}
              className="harbor-action-row"
              aria-label={`Deliver ${formatGoods(contract.cost)}`}
              disabled={locked || !board.legal.deliveries.includes(i)}
              onClick={() => submit({ kind: 'deliver', value: i })}
            >
              {contract.filled ? <CircleCheck aria-hidden /> : <Ship aria-hidden />}
              <span>
                <GoodsCost values={contract.cost} />
                <small>{contract.filled ? 'Filled' : `+${contract.points} points`}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="harbor-primary harbor-end"
        disabled={locked}
        onClick={() => submit({ kind: 'end' })}
      >
        {board.paired ? 'Finish paired turn' : 'End turn'}
      </button>
    </>
  )
}
