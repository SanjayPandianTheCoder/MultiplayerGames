/** REST endpoint paths relative to env.apiBaseUrl. These strings double as TanStack Query keys. */
export const ENDPOINTS = {
  authRegister: '/auth/register',
  authLogin: '/auth/login',
  authRefresh: '/auth/refresh',
  authLogout: '/auth/logout',
  authForgot: '/auth/forgot-password',
  authReset: '/auth/reset-password',
  games: '/games',
  activity: '/activity',
  pulse: '/pulse',
  rooms: '/rooms',
  publicRooms: '/rooms/public',
  joinRoom: '/rooms/join',
  currentRoom: '/rooms/current',
  history: '/matches/history',
  me: '/users/me',
  myPassword: '/users/me/password',
  myAchievements: '/users/me/achievements',
  userSearch: '/users/search',
  friends: '/friends',
  notifications: '/notifications',
  notificationsRead: '/notifications/read',
  leaderboardGlobal: '/leaderboards/global',
  admin: '/admin',
} as const

export const endpoint = {
  game: (slug: string) => `${ENDPOINTS.games}/${slug}`,
  gameStats: (slug: string) => `${ENDPOINTS.games}/${slug}/stats`,
  room: (code: string) => `${ENDPOINTS.rooms}/${code}`,
  roomChat: (code: string) => `${ENDPOINTS.rooms}/${code}/chat`,
  roomOp: (code: string, op: string) => `${ENDPOINTS.rooms}/${code}/${op}`,
  match: (id: string) => `/matches/${id}`,
  friendOp: (op: string) => `${ENDPOINTS.friends}/${op}`,
  leaderboard: (game: string) => `/leaderboards/${game}`,
  admin: (path: string) => `${ENDPOINTS.admin}/${path}`,
}

export const GLOBAL_LEADERBOARD = 'global'

/** TanStack Query keys that are not plain REST paths. */
export const QUERY_KEYS = {
  room: (code: string) => ['room', code] as const,
  chat: (code: string) => ['chat', code] as const,
}

export const REFRESH_COOKIE_ENDPOINT_PREFIX = '/auth'
