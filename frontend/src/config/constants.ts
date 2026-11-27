import type { PresenceStatus, RoomMode } from '../types'
import { env } from './env'

export const BRAND = env.brand

/** Viewport width (px) at or below which the mobile presentation is used. */
export const MOBILE_BREAKPOINT = 760

export const STORAGE_KEYS = {
  preferences: 'arena-preferences',
  soloRecords: 'arena-solo-records',
} as const

export const AVATARS = [
  '🎮',
  '🦊',
  '🐯',
  '🐼',
  '🐸',
  '🦄',
  '🐙',
  '🚀',
  '⚡',
  '🔥',
  '👾',
  '🤖',
  '🧠',
  '🎯',
  '🏆',
  '⚽',
  '🎲',
  '🐉',
  '🌟',
  '🦉',
]

export const QUICK_MESSAGES = ['Good luck!', 'Nice move!', 'Well played!', 'Good game!', 'Rematch?']

export const REACTIONS = ['👍', '👏', '😂', '😮', '🔥', '😢', '🎉', '❤️']

export const PRESENCE_LABEL: Record<PresenceStatus, string> = {
  Online: 'Online',
  Offline: 'Offline',
  InLobby: 'In lobby',
  InGame: 'In game',
  Matchmaking: 'Matchmaking',
  Away: 'Away',
}

export interface ModeAction {
  catalog: string
  mode: RoomMode
  label: string
}

/** Catalog mode names (games.modes) mapped to room modes accepted by POST /rooms. */
export const MODE_ACTIONS: ModeAction[] = [
  { catalog: 'Quick', mode: 'Quick', label: 'Quick play' },
  { catalog: 'Private', mode: 'Private', label: 'Private room' },
  { catalog: 'Public', mode: 'Public', label: 'Public room' },
]

export const MODE_LABEL: Record<RoomMode, string> = {
  Quick: 'Quick play',
  Private: 'Private',
  Public: 'Public',
}

export const XP_PER_LEVEL = 100

export const ADMIN_ROLES = ['Admin', 'SuperAdmin'] as const
export const ASSIGNABLE_ROLES = ['Player', 'Moderator', 'Admin'] as const
export const ACCOUNT_STATUSES = ['Active', 'Suspended', 'Banned'] as const
