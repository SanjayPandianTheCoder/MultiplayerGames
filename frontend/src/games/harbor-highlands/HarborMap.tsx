import { useState, type CSSProperties } from 'react'
import { Anchor, BadgeAlert, Building2, Compass, House, Maximize2, Mountain, Ship, Waves } from 'lucide-react'
import {
  goods,
  legalTargets,
  seatColors,
  type HarborBoard,
  type MapAction,
  type Point,
  type Tile,
} from './model'

const xUnit = 43.3013
const yUnit = 25

function TileContents({ tile, storm, rolled }: Readonly<{ tile: Tile; storm: boolean; rolled: boolean }>) {
  const good = goods[tile.terrain.resource]
  const Icon = good?.icon ?? (tile.island === -1 ? Waves : Mountain)
  const pips = tile.terrain.number ? 6 - Math.abs(tile.terrain.number - 7) : 0
  return (
    <>
      <Icon className="harbor-terrain-icon" aria-hidden strokeWidth={1.5} />
      {storm ? (
        <span className="harbor-weather" title="Storm blocks production">
          <BadgeAlert aria-hidden />
        </span>
      ) : (
        pips > 0 && (
          <span className={`harbor-token${pips === 5 ? ' hot' : ''}${rolled ? ' rolled' : ''}`}>
            {tile.terrain.number}
            <span aria-hidden>{'•'.repeat(pips)}</span>
          </span>
        )
      )}
    </>
  )
}

export function HarborMap({
  board,
  choice,
  locked,
  onPick,
  names,
}: Readonly<{
  board: HarborBoard
  choice: MapAction | null
  locked: boolean
  onPick: (kind: MapAction, id: number) => void
  names: string[]
}>) {
  const [zoom, setZoom] = useState(false)
  const points = board.sites.map(({ point }) => ({ x: point.x * xUnit, y: point.y * yUnit }))
  const left = Math.min(...points.map((p) => p.x)) - 45
  const top = Math.min(...points.map((p) => p.y)) - 46
  const width = Math.max(...points.map((p) => p.x)) - left + 45
  const height = Math.max(...points.map((p) => p.y)) - top + 46
  const position = (point: Point): CSSProperties => ({
    left: `${((point.x - left) * 100) / width}%`,
    top: `${((point.y - top) * 100) / height}%`,
  })
  const targets = new Set(!locked && choice ? board.legal[legalTargets[choice]] : [])
  const scoreRoll = board.dice[0] + board.dice[1]

  return (
    <div className="harbor-map-frame">
      <div className="harbor-map-scroll">
        <div
          className={`harbor-map${zoom ? ' is-zoomed' : ''}`}
          style={{ aspectRatio: `${width} / ${height}`, '--map-zoom': `${width}px` } as CSSProperties}
          role="group"
          aria-label="Island map"
        >
          {board.tiles.map((tile) => {
            const resource = tile.terrain.resource
            const style = {
              ...position({ x: tile.center.x * xUnit, y: tile.center.y * yUnit }),
              width: `${(xUnit * 200) / width}%`,
              height: `${(yUnit * 400) / height}%`,
            }
            const target = (choice === 'storm' || choice === 'beacon') && targets.has(tile.id)
            const storm = tile.id === board.storm
            const className = `harbor-hex terrain-${resource + 2}${storm ? ' storm' : ''}`
            const label =
              `${goods[resource]?.name ?? (tile.island < 0 ? 'Sea' : 'Barrens')} ${tile.terrain.number || ''}`.trim()
            const content = (
              <TileContents tile={tile} storm={storm} rolled={scoreRoll === tile.terrain.number} />
            )
            return target ? (
              <button
                key={tile.id}
                type="button"
                className={`${className} map-target`}
                style={style}
                aria-label={`Move storm to ${label}, tile ${tile.id + 1}`}
                onClick={() => onPick(choice, tile.id)}
              >
                {content}
              </button>
            ) : (
              <div
                key={tile.id}
                className={className}
                style={style}
                title={storm ? `${label} · Storm` : label}
              >
                {content}
              </div>
            )
          })}
          {board.edges.map((edge, i) => {
            const a = points[edge.a],
              b = points[edge.b]
            const piece = board.routes[i]
            const target = (choice === 'trail' || choice === 'ferry') && targets.has(i)
            if (!piece && !target && !edge.trail) return null
            const style = {
              ...position({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
              width: `${(Math.hypot(a.x - b.x, a.y - b.y) * 100) / width}%`,
              '--edge-angle': `${Math.atan2(b.y - a.y, b.x - a.x)}rad`,
              '--seat': piece ? seatColors[piece.seat] : undefined,
            } as CSSProperties
            const className = `harbor-edge${piece ? ' occupied' : ''}${piece?.kind === 1 ? ' ferry' : ''}`
            return target ? (
              <button
                key={i}
                type="button"
                className={`${className} map-target`}
                style={style}
                aria-label={`Build ${choice} on edge ${i + 1}`}
                onClick={() => onPick(choice, i)}
              />
            ) : (
              <div
                key={i}
                className={className}
                style={style}
                title={piece ? `${names[piece.seat]} · ${piece.kind === 0 ? 'Trail' : 'Ferry'}` : undefined}
              >
                {piece?.kind === 1 && <Ship aria-hidden />}
              </div>
            )
          })}
          {board.ports.map((port) => {
            const edge = board.edges[port.edge],
              a = points[edge.a],
              b = points[edge.b]
            const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            const adjacent = board.tiles.find(
              (tile) =>
                tile.island === 0 &&
                Math.hypot(tile.center.x * xUnit - middle.x, tile.center.y * yUnit - middle.y) < xUnit + 0.1,
            )
            const dx = middle.x - (adjacent?.center.x ?? 0) * xUnit,
              dy = middle.y - (adjacent?.center.y ?? 0) * yUnit
            const span = Math.hypot(dx, dy) || 1
            const good = goods[port.resource]
            const Icon = good?.icon ?? Anchor
            return (
              <div
                key={port.edge}
                className="harbor-port"
                title={good ? `2:1 ${good.name} harbor` : '3:1 general harbor'}
                style={position({ x: middle.x + (dx * 22) / span, y: middle.y + (dy * 22) / span })}
              >
                <Icon aria-hidden />
                {good ? '2:1' : '3:1'}
              </div>
            )
          })}
          {board.sites.map(({ island }, i) => {
            const piece = board.buildings[i]
            const target = (choice === 'camp' || choice === 'town') && targets.has(i)
            if (island < 0 || (!piece && !target)) return null
            const Icon = piece?.kind === 2 || choice === 'town' ? Building2 : House
            const style = {
              ...position(points[i]),
              '--seat': piece ? seatColors[piece.seat] : undefined,
            } as CSSProperties
            const className = `harbor-site${piece ? ' occupied' : ''}`
            const terrain = target
              ? board.tiles
                  .filter(
                    (tile) =>
                      tile.terrain.resource >= 0 &&
                      Math.hypot(tile.center.x * xUnit - points[i].x, tile.center.y * yUnit - points[i].y) <=
                        50.1,
                  )
                  .map((tile) => `${goods[tile.terrain.resource].name} ${tile.terrain.number}`)
                  .join(', ')
              : ''
            const label = `${choice === 'town' ? 'Upgrade to town' : 'Build camp'} at site ${i + 1}${terrain ? ` · ${terrain}` : ''}`
            return target ? (
              <button
                key={i}
                type="button"
                className={`${className} map-target`}
                style={style}
                aria-label={label}
                title={label}
                onClick={() => onPick(choice, i)}
              >
                <Icon aria-hidden />
              </button>
            ) : (
              <div
                key={i}
                className={className}
                style={style}
                title={`${names[piece!.seat]} · ${piece!.kind === 2 ? 'Town' : 'Camp'}`}
              >
                <Icon aria-hidden />
              </div>
            )
          })}
        </div>
      </div>
      <Compass aria-hidden className="harbor-compass" strokeWidth={1} />
      <button
        type="button"
        className="harbor-map-zoom"
        aria-pressed={zoom}
        onClick={() => setZoom((value) => !value)}
      >
        <Maximize2 aria-hidden />
        {zoom ? 'Fit map' : 'Zoom map'}
      </button>
    </div>
  )
}
