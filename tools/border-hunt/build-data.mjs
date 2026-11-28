import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// Natural Earth 1:50m Admin 0 map units (public domain).
// Pass the downloaded ne_50m_admin_0_map_units.geojson as the first argument.
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_map_units.geojson
const included = new Set(`
AFG ALB DZA AND AGO ATG ARG ARM AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BTN BOL BIH BWA BRA BRN BGR BFA BDI
CPV KHM CMR CAN CAF TCD CHL CHN COL COM COG COD CRI CIV HRV CUB CYP CZE DNK DJI DMA DOM ECU EGY SLV GNQ ERI EST SWZ
ETH FJI FIN FRA GAB GMB GEO DEU GHA GRC GRD GTM GIN GNB GUY HTI HND HUN ISL IND IDN IRN IRQ IRL ISR ITA JAM JPN JOR
KAZ KEN KIR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MDG MWI MYS MDV MLI MLT MHL MRT MUS MEX FSM MDA MCO MNG
MNE MAR MOZ MMR NAM NRU NPL NLD NZL NIC NER NGA PRK MKD NOR OMN PAK PLW PAN PNG PRY PER PHL POL PRT QAT ROU RUS
RWA KNA LCA VCT WSM SMR STP SAU SEN SRB SYC SLE SGP SVK SVN SLB SOM ZAF KOR SDS ESP LKA SDN SUR SWE CHE SYR TWN
TJK TZA THA TLS TGO TON TTO TUN TUR TKM TUV UGA UKR ARE GBR USA URY UZB VUT VAT VEN VNM YEM ZMB ZWE KOS PSX
`.trim().split(/\s+/))
const names = {
  BHS: 'Bahamas', BOL: 'Bolivia', BRN: 'Brunei', FSM: 'Micronesia', GEO: 'Georgia', IRN: 'Iran',
  KAZ: 'Kazakhstan', KOS: 'Kosovo', MDA: 'Moldova', SRB: 'Serbia', SWZ: 'Eswatini',
  TLS: 'Timor-Leste', TUR: 'Türkiye', TZA: 'Tanzania', USA: 'United States', VAT: 'Vatican City',
  VEN: 'Venezuela', VNM: 'Vietnam',
}
const aliases = {
  ARE: ['UAE'], BRN: ['Brunei Darussalam'], COG: ['Congo-Brazzaville'],
  COD: ['DR Congo', 'DRC', 'Congo-Kinshasa'], CPV: ['Cape Verde'], CIV: ["Côte d’Ivoire", "Cote d'Ivoire"],
  CZE: ['Czech Republic'], GBR: ['UK', 'Great Britain'], KOR: ['Republic of Korea'],
  MMR: ['Burma'], PRK: ['DPRK'], SWZ: ['Swaziland'], TLS: ['East Timor'], TUR: ['Turkey'],
  USA: ['US', 'USA', 'United States of America'], VAT: ['Holy See'],
}
const world = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const countries = new Map()
const neutral = []
for (const { properties: p, geometry } of world.features) {
  let code = p.ADM0_A3
  // Group subdivisions and independently administered map units under their playable country.
  code = ({ SOL: 'SOM', CYN: 'CYP', HKG: 'CHN', MAC: 'CHN', ALD: 'FIN' })[code] ?? code
  const excluded = p.TYPE === 'Dependency' || (code === 'FRA' && p.GU_A3 !== 'FXX')
    || (code === 'NLD' && p.GU_A3 !== 'NLD') || p.GU_A3 === 'TKL'
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  if (!included.has(code) || excluded) {
    neutral.push(...polygons)
    continue
  }
  if (!countries.has(code)) countries.set(code, { code, name: names[code] ?? p.ADMIN, continent: p.CONTINENT, polygons: [] })
  const country = countries.get(code)
  // Prefer the main unit over overseas subdivisions when assigning a continent.
  if (p.GEOUNIT === p.ADMIN) country.continent = p.CONTINENT
  country.polygons.push(...polygons)
}

const entries = [...countries.values()].sort((a, b) => a.code.localeCompare(b.code))
if (entries.length !== included.size) throw new Error('A playable country is missing from the map.')
const borderOwners = new Map()
const borders = new Set()
const key = (a, b) => [a, b].sort().join(':')
const radius = 6371.0088
const radians = Math.PI / 180
const square = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

function unit([longitude, latitude]) {
  const cos = Math.cos(latitude * radians)
  return [cos * Math.cos(longitude * radians), cos * Math.sin(longitude * radians), Math.sin(latitude * radians)]
}

function indexPoints(points) {
  const min = [1, 1, 1], max = [-1, -1, -1]
  for (const point of points) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], point[i])
      max[i] = Math.max(max[i], point[i])
    }
  }
  if (points.length <= 12) return { min, max, points, size: points.length }
  const spread = max.map((value, i) => value - min[i])
  const axis = spread.indexOf(Math.max(...spread))
  points.sort((a, b) => a[axis] - b[axis])
  const middle = points.length >> 1
  return { min, max, size: points.length, left: indexPoints(points.slice(0, middle)),
    right: indexPoints(points.slice(middle)) }
}

function lowerBound(a, b) {
  let bound = 0
  for (let i = 0; i < 3; i++) {
    const gap = Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i])
    bound += gap * gap
  }
  return bound
}

function nearest(a, b, best, bound = lowerBound(a, b)) {
  if (bound >= best) return best
  if (a.points && b.points) {
    for (const x of a.points) for (const y of b.points) best = Math.min(best, square(x, y))
    return best
  }
  if (!a.left || (b.left && b.size > a.size)) [a, b] = [b, a]
  const left = lowerBound(a.left, b)
  const right = lowerBound(a.right, b)
  return left < right
    ? nearest(a.right, b, nearest(a.left, b, best, left), right)
    : nearest(a.left, b, nearest(a.right, b, best, right), left)
}

for (const country of entries) {
  const points = []
  for (const ring of country.polygons.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const from = ring[i - 1]
      const to = ring[i]
      // A matching edge indicates a shared border. The antimeridian is a map seam.
      if (Math.abs(from[0]) !== 180 || Math.abs(to[0]) !== 180) {
        const edge = key(from.join(','), to.join(','))
        const owner = borderOwners.get(edge)
        if (owner && owner !== country.code) borders.add(key(owner, country.code))
        else borderOwners.set(edge, country.code)
      }
      const a = unit(from)
      const b = unit(to)
      const count = Math.max(1, Math.ceil(Math.sqrt(square(a, b)) * radius / 2))
      // Normalize the interpolated chord to sample the corresponding great-circle arc.
      for (let j = 0; j < count; j++) {
        const p = a.map((v, axis) => v + (b[axis] - v) * j / count)
        const magnitude = Math.hypot(...p)
        points.push(p.map((v) => v / magnitude))
      }
    }
  }
  country.index = indexPoints(points)
}

function distance(a, b) {
  if (a === b || borders.has(key(a.code, b.code))) return 0
  const best = nearest(a.index, b.index, 4)
  return Math.max(1, Math.round(2 * radius * Math.asin(Math.min(1, Math.sqrt(best) / 2))))
}

// Match real land boundaries where the 1:50m polygons generalize the line away.
for (const [a, b] of [['ITA', 'VAT'], ['ITA', 'SMR'], ['FRA', 'MCO']]) borders.add(key(a, b))

const matrix = entries.map(() => new Array(entries.length).fill(0))
for (let i = 0; i < entries.length; i++) {
  for (let j = i + 1; j < entries.length; j++) matrix[i][j] = matrix[j][i] = distance(entries[i], entries[j])
}
const get = (a, b) => matrix[entries.findIndex((entry) => entry.code === a)][entries.findIndex((entry) => entry.code === b)]
for (const [a, b] of [['IND', 'PAK'], ['USA', 'CAN'], ['GBR', 'IRL'], ['ISR', 'PSX'], ['FRA', 'MCO'], ['ZAF', 'LSO']]) {
  if (get(a, b) !== 0) throw new Error(`Missing land border ${a}–${b}`)
}
for (const [a, b, min, max] of [['GBR', 'FRA', 20, 50], ['USA', 'RUS', 1, 100], ['FRA', 'BRA', 5000, 9000]]) {
  const km = get(a, b)
  if (km < min || km > max) throw new Error(`Unexpected distance ${a}–${b}: ${km}`)
}
// Simplify only the display geometry. Distance clues keep the original boundary detail.
function simplify(points, first = 0, last = points.length - 1) {
  const [x, y] = points[first]
  const dx = points[last][0] - x
  const dy = points[last][1] - y
  const length = dx * dx + dy * dy
  let furthest = 0.16 ** 2
  let split = -1
  for (let i = first + 1; i < last; i++) {
    const px = points[i][0] - x
    const py = points[i][1] - y
    const t = length ? Math.max(0, Math.min(1, (px * dx + py * dy) / length)) : 0
    const error = (px - t * dx) ** 2 + (py - t * dy) ** 2
    if (error > furthest) {
      split = i
      furthest = error
    }
  }
  if (split < 0) return [points[first], points[last]]
  return [...simplify(points, first, split).slice(0, -1), ...simplify(points, split, last)]
}

function displayRing(ring) {
  const outline = simplify(ring)
  return outline.length >= 4 ? outline : ring
}

const path = (polygons) => polygons.flat().map((ring) => displayRing(ring).map(([lon, lat], i) =>
  `${i ? 'L' : 'M'}${+(2 * (lon + 180)).toFixed(1)},${+(2 * (84 - lat)).toFixed(1)}`).join('') + 'Z').join('')
// Center the globe on the largest polygon of a country with several landmasses.
function center(polygons) {
  let largest = 0
  let result = polygons[0][0][0]
  for (const [ring] of polygons) {
    let area = 0, x = 0, y = 0
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1]
      const [bx, by] = ring[i]
      const cross = ax * by - bx * ay
      area += cross
      x += (ax + bx) * cross
      y += (ay + by) * cross
    }
    if (Math.abs(area) > largest) {
      largest = Math.abs(area)
      result = [+(x / (3 * area)).toFixed(2), +(y / (3 * area)).toFixed(2)]
    }
  }
  return result
}
const info = ({ code, name, polygons }) => ({ code, name, aliases: aliases[code] ?? [], center: center(polygons) })
writeFileSync('backend/GameArena.Games/BorderHunt/distances.json.gz', gzipSync(JSON.stringify({
  codes: entries.map(({ code }) => code),
  continents: entries.map(({ code, continent }) => ({ MDV: 'Asia', MUS: 'Africa', SYC: 'Africa' })[code] ?? continent),
  matrix,
})))
writeFileSync('frontend/src/games/border-hunt/world.json', JSON.stringify({
  neutral: path(neutral),
  countries: entries.map((country) => ({ ...info(country), path: path(country.polygons) })),
}))
console.log(`Generated distances and map paths for ${entries.length} countries.`)
