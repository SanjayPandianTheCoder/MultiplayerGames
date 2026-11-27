import type { Paged, Stats, User } from '../types'

export interface PopularGame {
  game: string
  played: number
}

export type Primitive = string | number | boolean | null

export interface DashboardData {
  popular?: PopularGame[]
  health?: Record<string, Primitive>
  [metric: string]: unknown
}

export interface AdminUserRow {
  id: string
  name: string
  username: string
  email: string
  role: string
  status: string
  stats?: Stats
}

interface LegacyUserRow {
  player: User
  status: string
  stats?: Stats
}

type RawUserRow = LegacyUserRow | (User & { status: string })

function isLegacy(row: RawUserRow): row is LegacyUserRow {
  return 'player' in row
}

/** Accept both `{ player, status }` rows and flat user rows. */
export function normalizeUser(row: RawUserRow): AdminUserRow {
  const user = isLegacy(row) ? row.player : row
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    status: row.status,
    stats: row.stats ?? user.stats,
  }
}

export function itemsOf<T>(data: T[] | Paged<T> | null | undefined): T[] {
  if (!data) return []
  return Array.isArray(data) ? data : data.items
}

export type RawUsers = RawUserRow[] | Paged<RawUserRow>

export interface AdminMatch {
  id: string
  room: string
  game: string
  started: string
  status?: string
  finished?: boolean
  players?: { id: string; name: string }[]
  version?: number
}

export interface AdminMatchDetail {
  session?: Record<string, unknown>
  actions?: { actor: string; action?: { kind: string; value?: number }; time: string; version: number }[]
  presence?: Record<string, string>
  [key: string]: unknown
}

export interface Report {
  id: string
  user: string
  from: string
  text: string
  time: string
  status?: string
  resolved?: boolean
}

export interface AuditEntry {
  id: string
  actor: string
  action: string
  subject: string
  time: string
}

export type PlatformSettings = Record<string, Primitive>

export function isActiveMatch(match: AdminMatch): boolean {
  if (match.status)
    return match.status === 'InProgress' || match.status === 'Paused' || match.status === 'Starting'
  return !match.finished
}

export function humanize(key: string): string {
  const spaced = key.replace(/([a-z])([A-Z])/g, '$1 $2')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}
