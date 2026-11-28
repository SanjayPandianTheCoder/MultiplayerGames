// Shared API contracts. Shapes follow ARCHITECTURE.md (JSON camelCase).

export type Role = 'Player' | 'Moderator' | 'Admin' | 'SuperAdmin'
export type PresenceStatus = 'Online' | 'Offline' | 'InLobby' | 'InGame' | 'Matchmaking' | 'Away'
export type RoomMode = 'Quick' | 'Private' | 'Public'
export type RoomStatus = 'Waiting' | 'Playing' | 'Completed' | 'Closed'
export type ResultReason = 'Completed' | 'Surrender' | 'Disconnected' | 'Abandoned' | 'Cancelled'
export type Outcome = 'Completed together' | 'Unfinished' | 'Victory' | 'Defeat' | 'Draw' | 'Cancelled'

export interface Stats {
  level: number
  xp: number
  played: number
  wins: number
  losses: number
  draws: number
  streak: number
  bestStreak: number
}

export interface PublicUser {
  id: string
  username: string
  name: string
  avatar: string
  bio: string
  country: string
  stats?: Stats
}

export interface User extends PublicUser {
  email: string
  role: Role
  created?: string
  lastActive?: string
}

export interface Settings {
  seconds: number
  bestOf: number
  attempts: number
  setupSeconds: number
  suddenDeath: boolean
  thiefCount?: number
  revealInterval?: number
  visitContinents?: boolean
  countryGoal?: number
  continentGoal?: number
  wordDuel?: boolean
  nightlineRounds?: number
  harborExpansion?: number
}

export type SettingValue = number | boolean

export interface SettingOption {
  key: keyof Settings
  label: string
  values: SettingValue[]
  unit?: string
  labels?: string[] | null
  min?: number | null
  max?: number | null
  when?: { key: keyof Settings; value: SettingValue } | null
  minPlayersForChoices?: number[] | null
  maxPlayersForChoices?: number[] | null
}

export interface Game {
  id: string
  slug: string
  name: string
  shortDescription: string
  description: string
  category: string
  rules: string
  howToPlay: string
  art: string
  banner: string
  min: number
  max: number
  playerCounts: number[]
  minutes: number
  order: number
  modes: string[]
  defaults: Settings
  options: SettingOption[]
  visible: boolean
  enabled: boolean
  featured: boolean
  comingSoon: boolean
  maintenance: boolean
  available: boolean
  /** Whether hosts can fill seats with computer players. */
  bots: boolean
  /** Single-player game played in the browser: no rooms, matchmaking or server stats. */
  solo: boolean
  version: number
  created: string
  updated: string
}

/** Strength of a computer player. */
export type BotLevel = 'Easy' | 'Medium' | 'Hard'

export interface Seat {
  id: string
  name: string
  avatar: string
  ready: boolean
  /** Difficulty of a computer player; absent or null for people. */
  bot?: BotLevel | null
}

export interface Room {
  id: string
  game: string
  host: string
  players: Seat[]
  capacity: number
  mode: RoomMode
  status: RoomStatus
  settings: Settings
  session: string | null
  version: number
  created: string
}

export interface GameOutcome {
  winners: string[]
  scores: number[]
}

export interface GameView<B = unknown> {
  players: string[]
  eliminated: number[]
  turn: number
  round: number
  scores: number[]
  result: GameOutcome | null
  deadline: string
  settings: Settings
  seat: number
  status: 'InProgress' | 'Completed'
  board: B
}

export interface Result {
  id: string
  game: string
  mode: RoomMode
  players: Seat[]
  winners: string[]
  scores: number[]
  started: string
  completed: string
  reason: ResultReason
  xp?: Record<string, number>
}

export interface Snapshot<B = unknown> {
  room: Room
  version: number | null
  game: GameView<B> | null
  result: Result | null
  presence: Record<string, 'Online' | 'Offline'>
  graceSeconds: number
  serverTime: string
}

/** Snapshot stamped with the local receive time so timers can be re-based on server time. */
export interface TimedSnapshot<B = unknown> extends Snapshot<B> {
  /** serverTime - local receive time, in milliseconds. */
  clockOffset: number
}

export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface Move {
  text?: string
  kind: string
  value?: number
  board?: number[]
}

export interface ActionLog {
  id?: string
  actor: string
  action?: Move
  move?: Move
  version: number
  time: string
}

export interface MatchDetail {
  result: Result
  actions: ActionLog[]
  durationSeconds: number
}

export interface ChatMessage {
  id: string
  room: string
  user: string
  name: string
  message: string
  time: string
}

export interface FriendEdge {
  from: string
  to: string
  status: 'Pending' | 'Friends' | 'Blocked'
}

export interface Friend {
  edge: FriendEdge
  player: PublicUser
  status: PresenceStatus
}

export interface Notice {
  id: string
  user: string
  from: string
  kind?: string
  text: string
  room?: string | null
  read?: boolean
  time: string
}

export interface LeaderRow {
  id: string
  name: string
  avatar?: string
  played: number
  wins: number
  losses: number
  draws: number
  winRate?: number
  xp: number
}

export type Activity = Record<string, { online: number; played: number; rooms?: number }>

export interface Pulse {
  online: number
  rooms: number
  active: number
  announcement: string
}

export interface PlayerStats extends Partial<Stats> {
  user: string
  game: string
  played: number
  wins: number
  losses: number
  draws: number
  xp: number
}

export interface Achievement {
  id?: string
  name: string
  description: string
  unlocked: boolean
  unlockedAt?: string
}

/** GET /rooms/current: the one room the player is held in (waiting, playing or a pending rematch). */
export interface CurrentRoom {
  code: string
  game: string
  gameName: string
  status: RoomStatus
  mode: RoomMode
  players: number
  capacity: number
  isHost: boolean
}

export interface AuthResponse {
  accessToken: string
  user: User
}
