/** Named timing values (milliseconds unless stated otherwise). */
export const TIMING = {
  hubRetryMs: 4000,
  tokenRefreshMarginMs: 15000,
  publicRoomsRefreshMs: 6000,
  activityRefreshMs: 15000,
  countdownTickMs: 250,
  heroRotateMs: 7000,
  reactionLifetimeMs: 2600,
  roomRefreshDebounceMs: 60,
  queryStaleMs: 5000,
  roundBannerMs: 1600,
  kickRevealMs: 1800,
} as const

export const LIMITS = {
  chatLength: 280,
  chatHistory: 50,
  reportLength: 280,
  cancelReasonLength: 240,
  roomCodeLength: 6,
  bioLength: 240,
  nameMin: 2,
  nameMax: 32,
  countryLength: 60,
  avatarLength: 8,
  passwordMin: 10,
  passwordMax: 128,
  searchMin: 2,
  historyPageSize: 20,
  previewRows: 5,
  bingoLetters: 5,
} as const
