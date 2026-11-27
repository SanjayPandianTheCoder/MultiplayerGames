/** Client-side route paths. Builders keep parameterised URLs in one place. */
export const ROUTES = {
  home: '/',
  games: '/games',
  lobby: '/lobby',
  friends: '/friends',
  rankings: '/rankings',
  history: '/history',
  profile: '/profile',
  settings: '/settings',
  notifications: '/notifications',
  login: '/login',
  reset: '/reset',
  admin: '/admin',
} as const

export const paths = {
  game: (slug: string) => `${ROUTES.games}/${slug}`,
  solo: (slug: string) => `${ROUTES.games}/${slug}/solo`,
  room: (code: string) => `/room/${code}`,
  match: (id: string) => `${ROUTES.history}/${id}`,
  lobbyWithCode: (code: string) => `${ROUTES.lobby}?code=${encodeURIComponent(code)}`,
  friendsForRoom: (code: string) => `${ROUTES.friends}?room=${encodeURIComponent(code)}`,
  rankingsForGame: (game: string) => `${ROUTES.rankings}?game=${encodeURIComponent(game)}`,
  login: (next?: string) => (next ? `${ROUTES.login}?next=${encodeURIComponent(next)}` : ROUTES.login),
  admin: (section = '') => (section ? `${ROUTES.admin}/${section}` : ROUTES.admin),
}

export const ROOM_PATH_PREFIX = '/room/'

/** Accept only same-origin relative redirect targets. */
export function safeNext(next: string | null): string {
  if (next?.startsWith('/') && !next.startsWith('//')) return next
  return ROUTES.home
}
