import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { createGlobe, type GlobeView } from './globe-renderer'
import { usePreferences } from '../../stores/preferences'
import { CountryLabel, FlatMap, MapTools, type RenderedRoute } from './FlatMap'
import {
  countryAt,
  countryCenters,
  globePoint,
  GLOBE_DIAMETER_RATIO,
  MAP_HEIGHT,
  MAP_WIDTH,
  NORTH_OFFSET,
  RADIANS,
  routePath,
  TRAVEL_STYLES,
  type MapRoute,
} from './mapGeometry'
import world from './world.json'

const START: GlobeView = { longitude: 15 * RADIANS, latitude: 20 * RADIANS, zoom: 1 }
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const NO_ROUTES: readonly MapRoute[] = []
type Renderer = NonNullable<ReturnType<typeof createGlobe>>

function createAtlas() {
  if (typeof Path2D === 'undefined') return null
  const canvas = document.createElement('canvas')
  // WebGL 1 needs a power-of-two texture for repeat wrapping and mipmaps.
  canvas.width = 2048
  canvas.height = 1024
  const context = canvas.getContext('2d')
  if (!context) return null
  const neutral = new Path2D(world.neutral)
  const countries = world.countries.map(({ code, path }) => ({ code, shape: new Path2D(path) }))
  return {
    canvas,
    paint(colors: ReadonlyMap<string, string>, routes: readonly RenderedRoute[]) {
      context.resetTransform()
      context.fillStyle = '#18364d'
      context.fillRect(0, 0, canvas.width, canvas.height)
      // Map coordinates span 720 x 360, with the north pole at y = -12.
      context.setTransform(
        canvas.width / MAP_WIDTH,
        0,
        0,
        canvas.height / MAP_HEIGHT,
        0,
        (NORTH_OFFSET * canvas.height) / MAP_HEIGHT,
      )
      context.strokeStyle = '#1e3041'
      context.lineWidth = 0.32
      context.lineJoin = 'round'
      context.fillStyle = '#354c5e'
      context.fill(neutral, 'evenodd')
      for (const { code, shape } of countries) {
        if (colors.has(code)) continue
        context.fillStyle = '#4b6576'
        context.fill(shape, 'evenodd')
        context.stroke(shape)
      }
      // Paint guessed countries last so even a small highlighted island or enclave stays visible.
      for (const { code, shape } of countries) {
        const color = colors.get(code)
        if (!color) continue
        context.fillStyle = color
        context.fill(shape, 'evenodd')
        context.strokeStyle = color
        context.stroke(shape)
      }
      context.setTransform(canvas.width / MAP_WIDTH, 0, 0, canvas.height / MAP_HEIGHT, 0, 0)
      context.lineCap = 'round'
      for (const { path, mode, selected } of routes) {
        const style = TRAVEL_STYLES[mode]
        context.strokeStyle = style.color
        context.globalAlpha = selected ? 1 : 0.55
        context.lineWidth = selected ? 2.4 : 1.3
        context.setLineDash(style.dash)
        context.stroke(new Path2D(path))
      }
      context.globalAlpha = 1
      context.setLineDash([])
    },
  }
}

interface GlobeProps {
  colors: ReadonlyMap<string, string>
  focusCode?: string | null
  onUnavailable: () => void
  label: string
  routes: readonly RenderedRoute[]
}

function Globe({ colors, focusCode, onUnavailable, label, routes }: Readonly<GlobeProps>) {
  const instructionsId = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<Renderer | null>(null)
  const atlas = useRef<ReturnType<typeof createAtlas>>(null)
  const view = useRef<GlobeView>({ ...START })
  const lastFocus = useRef<string | null | undefined>(undefined)
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [country, setCountry] = useState<string>()

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const model = createGlobe(element)
    const texture = model ? createAtlas() : null
    if (!model || !texture) {
      model?.dispose()
      onUnavailable()
      return
    }
    renderer.current = model
    atlas.current = texture
    const resize = new ResizeObserver(() => model.draw(view.current))
    resize.observe(element)
    element.addEventListener('webglcontextlost', onUnavailable)
    return () => {
      element.removeEventListener('webglcontextlost', onUnavailable)
      resize.disconnect()
      model.dispose()
      renderer.current = null
      atlas.current = null
    }
  }, [onUnavailable])

  useEffect(() => {
    const texture = atlas.current
    const model = renderer.current
    if (!texture || !model) return
    if (focusCode !== lastFocus.current) {
      lastFocus.current = focusCode
      const center = focusCode ? countryCenters.get(focusCode) : undefined
      if (center) {
        view.current.longitude = center[0] * RADIANS
        view.current.latitude = center[1] * RADIANS
      }
    }
    texture.paint(colors, routes)
    model.setTexture(texture.canvas)
    model.draw(view.current)
  }, [colors, focusCode, routes])

  function showCenter() {
    setCountry(countryAt(globePoint(0, 0, view.current.longitude, view.current.latitude)))
  }

  function showPointer(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const radius = (Math.min(rect.width, rect.height) * GLOBE_DIAMETER_RATIO * view.current.zoom) / 2
    if (!radius) return
    const x = (event.clientX - rect.left - rect.width / 2) / radius
    const y = (rect.top + rect.height / 2 - event.clientY) / radius
    setCountry(countryAt(globePoint(x, y, view.current.longitude, view.current.latitude)))
  }

  function rotate(longitude: number, latitude: number) {
    view.current.longitude = (view.current.longitude + longitude) % (2 * Math.PI)
    view.current.latitude = clamp(view.current.latitude + latitude, -Math.PI / 2, Math.PI / 2)
    renderer.current?.draw(view.current)
    showCenter()
  }

  function zoom(multiplier: number) {
    view.current.zoom = clamp(view.current.zoom * multiplier, 0.8, 2.5)
    renderer.current?.draw(view.current)
  }

  function reset() {
    view.current = { ...START }
    renderer.current?.draw(view.current)
    setCountry(undefined)
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    setDragging(true)
    showCenter()
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    const origin = drag.current
    if (!origin || event.pointerId !== origin.pointer) {
      showPointer(event)
      return
    }
    const size = Math.min(event.currentTarget.clientWidth, event.currentTarget.clientHeight)
    if (!size) return
    origin.moved ||= origin.x !== event.clientX || origin.y !== event.clientY
    const sensitivity = Math.PI / (size * view.current.zoom)
    rotate((origin.x - event.clientX) * sensitivity, (event.clientY - origin.y) * sensitivity)
    origin.x = event.clientX
    origin.y = event.clientY
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointer) return
    if (!current.moved && event.type === 'pointerup') showPointer(event)
    drag.current = null
    setDragging(false)
  }

  function onKey(event: KeyboardEvent<HTMLCanvasElement>) {
    const step = 12 * RADIANS
    switch (event.key) {
      case 'ArrowLeft':
        rotate(-step, 0)
        break
      case 'ArrowRight':
        rotate(step, 0)
        break
      case 'ArrowUp':
        rotate(0, step)
        break
      case 'ArrowDown':
        rotate(0, -step)
        break
      case '+':
      case '=':
        zoom(1.2)
        break
      case '-':
        zoom(1 / 1.2)
        break
      case 'Home':
        reset()
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <>
      <div className="bhGlobeViewport">
        <canvas
          ref={canvas}
          className={dragging ? 'bhGlobe bhGlobeDragging' : 'bhGlobe'}
          tabIndex={0}
          aria-label={label}
          aria-describedby={instructionsId}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onPointerLeave={() => {
            if (!drag.current) setCountry(undefined)
          }}
          onKeyDown={onKey}
        />
        <CountryLabel name={country} tracking={dragging} />
        <MapTools zoom={zoom} reset={reset} />
      </div>
      <p id={instructionsId} className="bhGlobeHint">
        Point at a country to name it. Drag or use the arrow keys to rotate.
      </p>
    </>
  )
}

export function GlobeMap({
  colors,
  focusCode,
  label,
  children,
  routes = NO_ROUTES,
}: Readonly<{
  colors: ReadonlyMap<string, string>
  focusCode?: string | null
  label: string
  children: ReactNode
  routes?: readonly MapRoute[]
}>) {
  const preference = usePreferences((state) => state.worldMapView)
  const setPreference = usePreferences((state) => state.set)
  const [globeUnavailable, setGlobeUnavailable] = useState(false)
  const useFlatMap = useCallback(() => setGlobeUnavailable(true), [])
  const flat = globeUnavailable || preference === 'flat'
  const rendered = useMemo(() => routes.map((route) => ({ ...route, path: routePath(route) })), [routes])
  return (
    <figure className="bhMap">
      <div className="bhMapModes" role="group" aria-label="Map view">
        <button
          type="button"
          aria-pressed={!flat}
          disabled={globeUnavailable}
          onClick={() => setPreference({ worldMapView: 'globe' })}
        >
          3D globe
        </button>
        <button type="button" aria-pressed={flat} onClick={() => setPreference({ worldMapView: 'flat' })}>
          Flat map
        </button>
      </div>
      {flat ? (
        <FlatMap
          colors={colors}
          focusCode={focusCode}
          label={label.replace('3D globe', 'Flat map')}
          routes={rendered}
        />
      ) : (
        <Globe
          colors={colors}
          focusCode={focusCode}
          onUnavailable={useFlatMap}
          label={label}
          routes={rendered}
        />
      )}
      <figcaption>{children}</figcaption>
    </figure>
  )
}
