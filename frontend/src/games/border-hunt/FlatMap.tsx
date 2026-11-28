import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import world from './world.json'
import {
  countryAt,
  countryCenters,
  MAP_HEIGHT,
  MAP_WIDTH,
  mapPosition,
  NORTH_OFFSET,
  TRAVEL_STYLES,
  type MapRoute,
} from './mapGeometry'

export interface RenderedRoute extends MapRoute {
  path: string
}

interface MapProps {
  colors: ReadonlyMap<string, string>
  focusCode?: string | null
  label: string
  routes: readonly RenderedRoute[]
}

export function MapTools({ zoom, reset }: Readonly<{ zoom: (factor: number) => void; reset: () => void }>) {
  return (
    <div className="bhGlobeControls" role="group" aria-label="Map controls">
      <button type="button" aria-label="Zoom in" onClick={() => zoom(1.2)}>
        +
      </button>
      <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}>
        −
      </button>
      <button type="button" onClick={reset}>
        Reset view
      </button>
    </div>
  )
}

export function CountryLabel({ name, tracking }: Readonly<{ name?: string; tracking: boolean }>) {
  return (
    <>
      {tracking && (
        <span className="bhMapReticle" aria-hidden="true">
          +
        </span>
      )}
      {(name || tracking) && (
        <output className="bhMapCountry" aria-live="off">
          {name ?? 'No country here'}
        </output>
      )}
    </>
  )
}

const FIT = { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2, zoom: 1 }

function bounded(x: number, y: number, zoom: number) {
  const dx = MAP_WIDTH / zoom / 2
  const dy = MAP_HEIGHT / zoom / 2
  return {
    x: Math.max(dx, Math.min(MAP_WIDTH - dx, x)),
    y: Math.max(dy, Math.min(MAP_HEIGHT - dy, y)),
    zoom,
  }
}

export function FlatMap({ colors, focusCode, label, routes }: Readonly<MapProps>) {
  const [view, setView] = useState(FIT)
  const [name, setName] = useState<string>()
  const [tracking, setTracking] = useState(false)
  const zoomTarget = useRef({ x: FIT.x, y: FIT.y })
  const drag = useRef<{ id: number; x: number; y: number; camera: typeof FIT } | null>(null)

  useEffect(() => {
    const center = focusCode ? countryCenters.get(focusCode) : undefined
    if (!center) return
    const [x, y] = mapPosition(center[0], center[1])
    zoomTarget.current = { x, y }
    setView((current) => bounded(x, y, current.zoom))
  }, [focusCode])

  function zoom(factor: number) {
    setView((current) => {
      const { x, y } = zoomTarget.current
      return bounded(x, y, Math.min(5, Math.max(1, current.zoom * factor)))
    })
  }

  function reset() {
    zoomTarget.current = { x: FIT.x, y: FIT.y }
    setName(undefined)
    setView(FIT)
  }

  function identify(event: PointerEvent<SVGSVGElement>, camera = view) {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const x = camera.x + (((event.clientX - rect.left) / rect.width - 0.5) * MAP_WIDTH) / camera.zoom
    const y = camera.y + (((event.clientY - rect.top) / rect.height - 0.5) * MAP_HEIGHT) / camera.zoom
    setName(countryAt([x, y]))
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, camera: view }
    setTracking(view.zoom > 1)
    if (view.zoom > 1) setName(countryAt([view.x, view.y]))
    else identify(event)
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const pointer = drag.current
    if (!pointer || pointer.id !== event.pointerId || view.zoom === 1) {
      identify(event)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const origin = pointer.camera
    const x = origin.x - ((event.clientX - pointer.x) * MAP_WIDTH) / rect.width / origin.zoom
    const y = origin.y - ((event.clientY - pointer.y) * MAP_HEIGHT) / rect.height / origin.zoom
    const camera = bounded(x, y, origin.zoom)
    zoomTarget.current = { x: camera.x, y: camera.y }
    setView(camera)
    setName(countryAt([camera.x, camera.y]))
  }

  function stop(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setTracking(false)
  }

  function key(event: KeyboardEvent<SVGSVGElement>) {
    const step = 28 / view.zoom
    const shifts: Record<string, number[]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const shift = shifts[event.key]
    if (shift) {
      const next = bounded(view.x + shift[0], view.y + shift[1], view.zoom)
      zoomTarget.current = { x: next.x, y: next.y }
      setView(next)
      setName(countryAt([next.x, next.y]))
    } else if (event.key === '+' || event.key === '=') zoom(1.2)
    else if (event.key === '-') zoom(1 / 1.2)
    else if (event.key === 'Home') reset()
    else return
    event.preventDefault()
  }

  const width = MAP_WIDTH / view.zoom
  const height = MAP_HEIGHT / view.zoom
  return (
    <>
      <div className="bhFlatViewport">
        <svg
          className={`bhFlatCanvas${tracking ? ' bhGlobeDragging' : ''}`}
          viewBox={`${view.x - width / 2} ${view.y - height / 2} ${width} ${height}`}
          role="img"
          aria-label={label}
          tabIndex={0}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          onPointerLeave={() => {
            if (!drag.current) setName(undefined)
          }}
          onKeyDown={key}
        >
          <g transform={`translate(0 ${NORTH_OFFSET})`}>
            <path className="bhLand" d={world.neutral} fill="#263746" />
            {world.countries.map(({ code, path }) => (
              <path className="bhLand" key={code} d={path} fill={colors.get(code) ?? '#334556'} />
            ))}
          </g>
          {routes.map(({ from, to, mode, path, selected }, index) => (
            <path
              key={`${from}-${to}-${mode}-${index}`}
              className="bhTransitPath"
              d={path}
              stroke={TRAVEL_STYLES[mode].color}
              opacity={selected ? 1 : 0.5}
              strokeWidth={selected ? 2.4 : 1.25}
              strokeDasharray={TRAVEL_STYLES[mode].dash.join(' ')}
            />
          ))}
        </svg>
        <CountryLabel name={name} tracking={tracking} />
        <MapTools zoom={zoom} reset={reset} />
      </div>
      <p className="bhGlobeHint">Point at a country to name it. Zoom in to pan.</p>
    </>
  )
}
