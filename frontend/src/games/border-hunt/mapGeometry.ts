import world from './world.json'

export const MAP_WIDTH = 720
export const MAP_HEIGHT = 360
export const NORTH_OFFSET = 12
export const RADIANS = Math.PI / 180
export const GLOBE_DIAMETER_RATIO = 0.86
export const countryCenters = new Map(world.countries.map(({ code, center }) => [code, center]))
export type TravelMode = 'road' | 'ship' | 'plane'

export const TRAVEL_STYLES: Record<TravelMode, { label: string; color: string; dash: number[] }> = {
  road: { label: 'Road', color: '#ffd47a', dash: [] },
  ship: { label: 'Ship', color: '#75dbec', dash: [5, 3] },
  plane: { label: 'Plane', color: '#c6a1fa', dash: [1, 3] },
}

export interface MapRoute {
  from: string
  to: string
  mode: TravelMode
  selected?: boolean
}

export function mapPosition(longitude: number, latitude: number) {
  return [(longitude + 180) * 2, (90 - latitude) * 2] as const
}

export function globePoint(x: number, y: number, longitude: number, latitude: number) {
  const depth = 1 - x * x - y * y
  if (depth < 0) return null
  const z = Math.sqrt(depth)
  const worldY = Math.cos(latitude) * y + Math.sin(latitude) * z
  const flatZ = Math.cos(latitude) * z - Math.sin(latitude) * y
  const worldX = Math.cos(longitude) * x + Math.sin(longitude) * flatZ
  const worldZ = Math.cos(longitude) * flatZ - Math.sin(longitude) * x
  return mapPosition(
    Math.atan2(worldX, worldZ) / RADIANS,
    Math.asin(Math.max(-1, Math.min(1, worldY))) / RADIANS,
  )
}

function makePicker() {
  if (typeof Path2D === 'undefined') return null
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return null
  const boundaries = world.countries.map(({ name, path }) => {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const [, x, y] of path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
      minX = Math.min(minX, Number(x))
      maxX = Math.max(maxX, Number(x))
      minY = Math.min(minY, Number(y))
      maxY = Math.max(maxY, Number(y))
    }
    return { name, shape: new Path2D(path), minX, maxX, minY, maxY }
  })
  return (x: number, y: number) => {
    const rawY = y - NORTH_OFFSET
    return boundaries.find(
      ({ shape, minX, maxX, minY, maxY }) =>
        x >= minX &&
        x <= maxX &&
        rawY >= minY &&
        rawY <= maxY &&
        context.isPointInPath(shape, x, rawY, 'evenodd'),
    )?.name
  }
}

let picker: ReturnType<typeof makePicker> | undefined

export function countryAt(point: readonly [number, number] | null) {
  if (!point) return undefined
  if (picker === undefined) picker = makePicker()
  return picker?.(...point)
}

function unit([longitude, latitude]: number[]) {
  const lng = longitude * RADIANS
  const lat = latitude * RADIANS
  return [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)]
}

export function routePath(route: MapRoute) {
  const from = countryCenters.get(route.from)
  const to = countryCenters.get(route.to)
  if (!from || !to) return ''
  const a = unit(from)
  const b = unit(to)
  const angle = Math.acos(
    Math.max(
      -1,
      Math.min(
        1,
        a.reduce((dot, value, index) => dot + value * b[index], 0),
      ),
    ),
  )
  const sin = Math.sin(angle)
  if (sin < 0.000001) return ''
  const normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const direction = route.from < route.to ? 1 : -1
  const bend =
    (route.mode === 'road' ? 0 : route.mode === 'ship' ? 1 : -1) * direction * Math.min(0.025, angle / 7)
  let path = ''
  let previous: readonly [number, number] | undefined
  const points = Math.max(8, Math.ceil(angle / 0.04))
  const coord = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`
  for (let i = 0; i <= points; i++) {
    const t = i / points
    const [u, v, w] = a.map(
      (value, index) =>
        (value * Math.sin((1 - t) * angle) +
          b[index] * Math.sin(t * angle) +
          normal[index] * bend * Math.sin(Math.PI * t)) /
        sin,
    )
    const point = mapPosition(Math.atan2(v, u) / RADIANS, Math.atan2(w, Math.hypot(u, v)) / RADIANS)
    const [x, y] = point
    if (!previous) path += 'M' + coord(x, y)
    else if (Math.abs(x - previous[0]) > MAP_WIDTH / 2) {
      // Continue from the opposite edge when a route crosses the date line.
      const edge = previous[0] > x ? MAP_WIDTH : 0
      const opposite = MAP_WIDTH - edge
      const adjustedX = x + edge - opposite
      const crossingY = previous[1] + ((y - previous[1]) * (edge - previous[0])) / (adjustedX - previous[0])
      path += 'L' + coord(edge, crossingY) + 'M' + coord(opposite, crossingY) + 'L' + coord(x, y)
    } else path += 'L' + coord(x, y)
    previous = point
  }
  return path
}
