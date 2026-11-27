import type { Outcome, Result } from '../types'

const SECONDS_PER_MINUTE = 60
const MS_PER_SECOND = 1000
const PERCENT = 100

export function playerRange(min: number, max: number): string {
  if (max === 1) return 'Single player'
  if (min === max) return `${min} players`
  return `${min}–${max} players`
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE)
  const rest = seconds % SECONDS_PER_MINUTE
  if (minutes === 0) return `${rest}s`
  return `${minutes}m ${rest.toString().padStart(2, '0')}s`
}

export function resultDurationSeconds(result: Pick<Result, 'started' | 'completed'>): number {
  return (Date.parse(result.completed) - Date.parse(result.started)) / MS_PER_SECOND
}

export function outcomeFor(
  result: Pick<Result, 'reason' | 'winners'> & Partial<Pick<Result, 'game' | 'scores'>>,
  userId: string | undefined,
): Outcome {
  if (result.reason === 'Cancelled') return 'Cancelled'
  if (result.game === 'word-ladder') return result.scores?.[0] ? 'Completed together' : 'Unfinished'
  if (result.winners.length === 0) return 'Draw'
  if (userId && result.winners.includes(userId)) return 'Victory'
  return 'Defeat'
}

export function winRate(wins: number, played: number): string {
  if (played <= 0) return '0%'
  return `${Math.round((wins / played) * PERCENT)}%`
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

export function initialOf(name: string | undefined): string {
  return (name?.trim()[0] ?? '?').toUpperCase()
}

export function scoreLine(players: { name: string }[], scores: number[]): string {
  return players.map((player, index) => `${player.name} ${scores[index] ?? 0}`).join(' · ')
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
