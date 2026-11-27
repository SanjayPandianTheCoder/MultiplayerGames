export const SIZE = 8
export const FLEET = [4, 3, 3, 2, 2]
export type ShotResult = 'miss' | 'hit' | 'sunk'
export interface FleetBoard {
  phase: 'setup' | 'battle'
  size: number
  fleet: number[]
  myShips: number[]
  myConfirmed: boolean
  opponentConfirmed: boolean
  incoming: { cell: number; hit: boolean }[]
  outgoing: { cell: number; result: ShotResult }[]
  enemySunk: number[]
  myFleetStatus: boolean[]
  enemyFleetStatus: boolean[]
  revealedEnemyShips: number[] | null
  previousEnemyShips: number[] | null
}

export function shipCells(cell: number, dir: number, len: number): number[] {
  if (!Number.isInteger(cell) || cell < 0 || cell >= SIZE * SIZE || (dir !== 0 && dir !== 1)) return []
  const position = dir === 0 ? cell % SIZE : Math.floor(cell / SIZE)
  if (position + len > SIZE) return []
  return Array.from({ length: len }, (_, i) => cell + i * (dir === 0 ? 1 : SIZE))
}

export function layoutCells(layout: number[]) {
  return FLEET.map((len, i) => shipCells(layout[i * 2], layout[i * 2 + 1], len))
}

export function isValidLayout(layout: number[]) {
  if (layout.length !== FLEET.length * 2) return false
  const ships = layoutCells(layout)
  return (
    ships.every((cells, i) => cells.length === FLEET[i]) && new Set(ships.flat()).size === ships.flat().length
  )
}

export function rotateShip(layout: number[], ship: number) {
  const next = [...layout]
  next[2 * ship + 1] = 1 - next[2 * ship + 1]
  return isValidLayout(next) ? next : null
}

export function moveShip(layout: number[], ship: number, cell: number) {
  const next = [...layout]
  next[2 * ship] = cell
  return isValidLayout(next) ? next : null
}

export const coordinate = (cell: number) =>
  String.fromCharCode(65 + Math.floor(cell / SIZE)) + ((cell % SIZE) + 1)
