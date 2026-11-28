export type Mode = 1 | 2 | 3 | 4
export interface Station {
  id: number
  name: string
  x: number
  y: number
}
export interface Link {
  a: number
  b: number
  mode: Mode
}
export interface Step {
  to: number
  mode: Mode
  hidden: boolean
}
export interface Route extends Step {
  next: Step[]
}
export interface Patrol {
  seat: number
  station: number
  tickets: number[]
  index: number
  active: boolean
}
export interface Trace {
  leg: number
  ticket: string
  station: number | null
}
export interface Board {
  stations: Station[]
  links: Link[]
  fugitive: number
  activePatrol: number
  veils: number
  bursts: number
  log: Trace[]
  targetRound: number
  patrols: Patrol[]
  fugitiveStation: number | null
  lastSeen: Trace | null
  routes: Route[]
}

export const MODES: Record<Mode, string> = { 1: 'Street', 2: 'Tram', 3: 'Express', 4: 'Ferry' }
export const PATROL_COLORS = ['#8ad2ff', '#9be6bb', '#f7c985', '#ecabd2', '#c1b1ff']
export const ticketLabel = ({ mode, hidden }: Step) => MODES[mode] + (hidden ? ' · Veiled' : '')
export const routeKey = (step: Step) => `${step.to}:${step.mode}:${step.hidden}`
export const encode = (step: Step) => [step.to, step.hidden ? -step.mode : step.mode]
