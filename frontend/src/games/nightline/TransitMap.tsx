import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Focus, Minus, Plus, ScanLine } from 'lucide-react'
import { MODES, PATROL_COLORS, type Board, type Link, type Station, type Step } from './model'

const WIDTH = 730
const HEIGHT = 475
const FIT = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 }
const MAX_ZOOM = 3.2

function withinMap(x: number, y: number, zoom: number) {
  const halfWidth = WIDTH / zoom / 2
  const halfHeight = HEIGHT / zoom / 2
  return {
    zoom,
    x: Math.min(WIDTH - halfWidth, Math.max(halfWidth, x)),
    y: Math.min(HEIGHT - halfHeight, Math.max(halfHeight, y)),
  }
}

function linkPath(link: Link, stations: ReadonlyMap<number, Station>) {
  const a = stations.get(link.a)!
  const b = stations.get(link.b)!
  const dx = b.x - a.x
  const dy = b.y - a.y
  const bend = link.mode === 1 ? 0 : (link.mode * 6) / Math.hypot(dx, dy)
  return `M${a.x} ${a.y} Q${(a.x + b.x) / 2 - dy * bend} ${(a.y + b.y) / 2 + dx * bend} ${b.x} ${b.y}`
}

function selectedLink(links: readonly Link[], from: number | null | undefined, step?: Step) {
  return (
    step &&
    links.find(
      ({ a, b, mode }) =>
        mode === step.mode && ((a === from && b === step.to) || (b === from && a === step.to)),
    )
  )
}

interface MapProps {
  board: Board
  origin?: number | null
  first?: Step
  second?: Step
  firstChoices: ReadonlySet<number>
  secondChoices: ReadonlySet<number>
  onPick: (station: number) => void
}

export function TransitMap({
  board,
  origin,
  first,
  second,
  firstChoices,
  secondChoices,
  onPick,
}: Readonly<MapProps>) {
  const id = useId()
  const [camera, setCamera] = useState(FIT)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null)
  const suppressClick = useRef(false)
  const stations = useMemo(
    () => new Map(board.stations.map((station) => [station.id, station])),
    [board.stations],
  )
  const lines = useMemo(() => [...board.links].sort((a, b) => b.mode - a.mode), [board.links])
  const lastSeen = board.lastSeen?.station
  const sighting = lastSeen == null ? undefined : stations.get(lastSeen)
  const selected = [selectedLink(lines, origin, first), selectedLink(lines, first?.to, second)]

  function zoomBy(factor: number) {
    setCamera((current) =>
      withinMap(current.x, current.y, Math.min(MAX_ZOOM, Math.max(1, current.zoom * factor))),
    )
  }

  function keyDown(event: KeyboardEvent<SVGSVGElement>) {
    const step = 36 / camera.zoom
    switch (event.key) {
      case 'ArrowLeft':
        setCamera(withinMap(camera.x - step, camera.y, camera.zoom))
        break
      case 'ArrowRight':
        setCamera(withinMap(camera.x + step, camera.y, camera.zoom))
        break
      case 'ArrowUp':
        setCamera(withinMap(camera.x, camera.y - step, camera.zoom))
        break
      case 'ArrowDown':
        setCamera(withinMap(camera.x, camera.y + step, camera.zoom))
        break
      case '+':
      case '=':
        zoomBy(1.3)
        break
      case '-':
        zoomBy(1 / 1.3)
        break
      case 'Home':
        setCamera(FIT)
        break
      default:
        return
    }
    event.preventDefault()
  }

  function startDrag(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return
    suppressClick.current = false
    if (camera.zoom > 1)
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false }
  }

  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const pointer = drag.current
    if (!pointer || event.pointerId !== pointer.id) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (!pointer.active) {
      if (Math.hypot(dx, dy) < 6) return
      pointer.active = true
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(true)
    }
    const scale = event.currentTarget.getBoundingClientRect().width / (WIDTH / camera.zoom)
    if (!scale) return
    pointer.x = event.clientX
    pointer.y = event.clientY
    suppressClick.current = true
    setCamera((current) => withinMap(current.x - dx / scale, current.y - dy / scale, current.zoom))
  }

  function endDrag(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
  }

  const viewWidth = WIDTH / camera.zoom
  const viewHeight = HEIGHT / camera.zoom
  return (
    <figure className="nightMap" aria-label="Transit map and controls">
      <header className="nightMapHeader">
        <h2>Transit map</h2>
        <div className="nightMapTools" role="group" aria-label="Map controls">
          {sighting && (
            <button type="button" onClick={() => setCamera(withinMap(sighting.x, sighting.y, 2))}>
              <Focus aria-hidden /> <span>Last seen</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => zoomBy(1 / 1.3)}
            disabled={camera.zoom === 1}
          >
            <Minus aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => zoomBy(1.3)}
            disabled={camera.zoom === MAX_ZOOM}
          >
            <Plus aria-hidden />
          </button>
          <button type="button" onClick={() => setCamera(FIT)}>
            <ScanLine aria-hidden /> Fit map
          </button>
        </div>
      </header>
      <svg
        className={
          dragging
            ? 'nightViewport nightDragging'
            : camera.zoom > 1
              ? 'nightViewport nightPannable'
              : 'nightViewport'
        }
        viewBox={`${camera.x - viewWidth / 2} ${camera.y - viewHeight / 2} ${viewWidth} ${viewHeight}`}
        role="group"
        tabIndex={0}
        aria-label="Nightline transit map"
        aria-describedby={id + '-instructions'}
        onKeyDown={keyDown}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onClickCapture={(event) => {
          if (!suppressClick.current) return
          event.stopPropagation()
          suppressClick.current = false
        }}
      >
        <defs>
          <pattern id={id + '-grid'} width="29" height="29" patternUnits="userSpaceOnUse">
            <path d="M29 0H0V29" fill="none" stroke="#6f93b0" opacity=".1" />
          </pattern>
          <linearGradient id={id + '-water'} x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#235470" />
            <stop offset="1" stopColor="#132c45" />
          </linearGradient>
        </defs>
        <g aria-hidden="true">
          <path fill={`url(#${id}-grid)`} d="M0 0h730v475H0z" />
          <path
            className="nightBlocks"
            d="M0 0H290L316 87 258 119 140 91 0 110ZM0 274L107 256 205 290 342 276 349 404 287 475H0ZM730 0H417L382 97 418 117 547 103 730 121ZM730 281L645 263 524 284 391 272 405 403 445 475H730Z"
          />
          <path
            className="nightWater"
            stroke={`url(#${id}-water)`}
            d="M352 -35 C298 70 424 107 379 173 S330 248 359 303 S445 400 360 510"
          />
          <text className="nightDistrict" x="28" y="26">
            WEST BANK
          </text>
          <text className="nightDistrict" x="535" y="26">
            EAST BANK
          </text>
          {lines.map((link) => {
            const path = linkPath(link, stations)
            return (
              <g key={`${link.a}-${link.b}-${link.mode}`}>
                <path className={`nightLink nightUnderlay nightMode${link.mode}`} d={path} />
                <path className={`nightLink nightMode${link.mode}`} d={path} />
                {link.mode === 3 && <path className="nightLink nightRailCenter" d={path} />}
              </g>
            )
          })}
          {selected.map(
            (link, index) =>
              link && (
                <g key={index} className={index === 0 ? 'nightPreviewFirst' : 'nightPreviewSecond'}>
                  <path className="nightLink nightPreviewBack" d={linkPath(link, stations)} />
                  <path className="nightLink nightPreviewLine" d={linkPath(link, stations)} />
                </g>
              ),
          )}
        </g>
        {board.stations.map(({ id: number, name, x, y }) => {
          const patrol = board.patrols.find((pawn) => pawn.active && pawn.station === number)
          const active = number === origin
          const fugitive = number === board.fugitiveStation
          const stale = number === lastSeen && !fugitive
          const leg = number === second?.to ? 2 : number === first?.to ? 1 : 0
          const reach = secondChoices.has(number) ? 2 : firstChoices.has(number) ? 1 : 0
          const marker = fugitive ? '#ff9eac' : patrol ? PATROL_COLORS[patrol.index] : undefined
          const label = `Station ${number}, ${name}${fugitive ? ', fugitive' : patrol ? `, patrol ${patrol.index + 1}` : stale ? ', last seen here' : ''}`
          return (
            <g
              key={number}
              transform={`translate(${x} ${y})`}
              aria-label={label}
              role={reach ? 'button' : 'img'}
              tabIndex={reach ? 0 : undefined}
              className={reach ? 'nightStation nightReachable' : 'nightStation'}
              onClick={reach ? () => onPick(number) : undefined}
              onKeyDown={
                reach
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onPick(number)
                      }
                    }
                  : undefined
              }
            >
              <title>{label}</title>
              {reach ? <circle r="24" className="nightHit" /> : null}
              {stale && <circle r="24" className="nightSeen" />}
              {(active || reach > 0 || leg > 0) && (
                <circle
                  r="20"
                  className={`nightRing ${active ? 'nightOrigin' : reach === 2 || leg === 2 ? 'nightSecond' : ''}`}
                />
              )}
              <circle className={`nightNode ${leg ? 'nightSelectedNode' : ''}`} r="14" />
              <text className="nightNodeId" textAnchor="middle" y="4">
                {number}
              </text>
              {marker && (
                <g transform="translate(16 -15)" aria-hidden="true">
                  <circle className="nightPawn" r="9" fill={marker} />
                  <text className="nightPawnText" textAnchor="middle" y="2.8">
                    {fugitive ? 'F' : `P${patrol!.index + 1}`}
                  </text>
                </g>
              )}
              {leg > 0 && (
                <g transform="translate(-17 -15)" aria-hidden="true">
                  <circle className="nightLeg" r="8" />
                  <text className="nightPawnText" textAnchor="middle" y="2.8">
                    {leg}
                  </text>
                </g>
              )}
              <text className="nightNodeName" textAnchor="middle" y="30">
                {name}
              </text>
              {stale && (
                <text className="nightSighting" textAnchor="middle" y="42">
                  Seen · leg {board.lastSeen?.leg}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="nightMapFooter">
        <div className="nightLegend">
          {([1, 2, 3, 4] as const).map((mode) => (
            <span key={mode}>
              <i className={`nightMode${mode}`} />
              {MODES[mode]}
            </span>
          ))}
          <span>
            <i className="nightLast" />
            Last seen
          </span>
          {firstChoices.size > 0 && (
            <span>
              <i className="nightReachKey" />
              Reachable
            </span>
          )}
          {secondChoices.size > 0 && (
            <span>
              <i className="nightBurstKey" />
              Burst stop
            </span>
          )}
        </div>
        <p id={id + '-instructions'}>
          {firstChoices.size > 0
            ? 'Choose a highlighted station to plan a move. Zoom in to pan.'
            : 'Zoom in to pan with a drag or the arrow keys.'}
        </p>
      </figcaption>
    </figure>
  )
}
