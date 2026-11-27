export interface Kick {
  shooter: number
  /** Zone 0–5, or -1 when the shooter did not choose in time. */
  shot: number
  /** Zone 0–5, or -1 when the keeper did not choose in time. */
  save: number
  goal: boolean
}

/** Projection from the penalty-shootout engine. The opponent's current choice is never included. */
export interface PenaltyBoard {
  locked: boolean
  opponentLocked?: boolean
  taken: number[]
  history?: Kick[]
  lastKick?: Kick | null
  suddenDeath?: boolean
}

export interface Zone {
  id: number
  label: string
}

export const ZONES: Zone[] = [
  { id: 0, label: 'Top left' },
  { id: 1, label: 'Top center' },
  { id: 2, label: 'Top right' },
  { id: 3, label: 'Bottom left' },
  { id: 4, label: 'Bottom center' },
  { id: 5, label: 'Bottom right' },
]

export const ZONE_MOVE = 'zone'
export const NO_CHOICE = -1

export type Role = 'Shooter' | 'Goalkeeper'
export type KickOutcome = 'Goal!' | 'Saved!' | 'Missed!'

export function kickOutcome(kick: Kick): KickOutcome {
  if (kick.goal) return 'Goal!'
  if (kick.shot === NO_CHOICE) return 'Missed!'
  return 'Saved!'
}
