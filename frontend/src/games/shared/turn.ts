import type { GameSeat } from '../types'

/** Human-readable turn line shared by turn-based games. */
export function turnText(turn: number, mySeat: number, seats: GameSeat[], readOnly: boolean): string {
  if (readOnly) return 'Match finished'
  if (turn === mySeat) return 'Your turn'
  const name = seats[turn]?.name
  return name ? `${name}'s turn` : 'Waiting for the next turn'
}
