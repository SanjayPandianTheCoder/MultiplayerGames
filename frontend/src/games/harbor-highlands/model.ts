import { BrickWall, Mountain, TreePine, Wheat, Wind } from 'lucide-react'

export const goods = [
  { name: 'Timber', icon: TreePine, color: '#599266' },
  { name: 'Clay', icon: BrickWall, color: '#b85f49' },
  { name: 'Grain', icon: Wheat, color: '#c99742' },
  { name: 'Wool', icon: Wind, color: '#7f9b53' },
  { name: 'Stone', icon: Mountain, color: '#788da3' },
] as const

export const seatColors = ['#f0a54e', '#6ed5dd', '#ea8da1', '#b2d57a', '#b5a1ff', '#f8db76']
export const emptyGoods = () => goods.map(() => 0)
export const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)
export const formatGoods = (values: number[]) =>
  values.flatMap((count, i) => (count ? [`${count} ${goods[i].name.toLowerCase()}`] : [])).join(' · ')

export const charters = [
  { name: 'Supply Grant', kind: 'grant', rule: 'Take two different goods from the market.' },
  { name: 'Public Works', kind: 'works', rule: 'Build up to two free routes this turn.' },
  { name: 'Weather Beacon', kind: 'beacon', rule: 'Move the storm to another land tile.' },
  { name: 'Founding Deed', kind: null, rule: 'Worth one private victory point.' },
] as const

export const costs = {
  trail: [1, 1, 0, 0, 0],
  ferry: [1, 0, 0, 1, 0],
  camp: [1, 1, 1, 1, 0],
  town: [0, 0, 2, 0, 3],
  charter: [0, 0, 1, 1, 1],
}
export type MapAction = 'camp' | 'trail' | 'ferry' | 'town' | 'storm' | 'beacon'
export type Point = { x: number; y: number }
export type Piece = { seat: number; kind: number }
export type Tile = {
  id: number
  center: Point
  island: number
  terrain: { resource: number; number: number }
}
export type Edge = { a: number; b: number; trail: boolean; ferry: boolean }
export type Offer = { from: number; to: number; give: number[]; want: number[] }
export type Chronicle = { seat: number; kind: string; value: number }

export interface HarborBoard {
  phase: 'camp' | 'trail' | 'roll' | 'discard' | 'storm' | 'steal' | 'offer' | 'action' | 'finished'
  primary: number
  paired: boolean
  target: number
  maxRounds: number
  storm: number
  dice: number[]
  routeLeader: number
  freeRoutes: number
  offersLeft: number
  supply: number[]
  log: Chronicle[]
  offer: Offer | null
  shoals: boolean
  guild: boolean
  tiles: Tile[]
  sites: { point: Point; island: number }[]
  edges: Edge[]
  ports: { edge: number; resource: number }[]
  buildings: (Piece | null)[]
  routes: (Piece | null)[]
  contracts: { cost: number[]; points: number; filled: boolean }[]
  players: { goods: number; charters: number; routes: number; guildPoints: number; landfalls: number }[]
  hand: number[]
  charters: number[]
  ownScore: number
  chartersLeft: number
  rates: number[]
  legal: {
    camps: number[]
    trails: number[]
    ferries: number[]
    towns: number[]
    storm: number[]
    steal: number[]
    deliveries: number[]
    charters: number[]
    beacon: number[]
    buy: boolean
    accept: boolean
    discard: number
  }
}

export const legalTargets = {
  camp: 'camps',
  trail: 'trails',
  ferry: 'ferries',
  town: 'towns',
  storm: 'storm',
  beacon: 'beacon',
} as const
