import {
  Compass,
  History,
  House,
  Radio,
  Settings,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ROOM_PATH_PREFIX, ROUTES } from './routes'

export interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
  group: 'PLAY' | 'COMMUNITY' | 'ACCOUNT'
}

export const NAV_ITEMS: NavItem[] = [
  { to: ROUTES.home, label: 'Home', short: 'Home', icon: House, group: 'PLAY' },
  { to: ROUTES.games, label: 'Explore games', short: 'Games', icon: Compass, group: 'PLAY' },
  { to: ROUTES.lobby, label: 'Multiplayer lobby', short: 'Lobby', icon: Radio, group: 'PLAY' },
  { to: ROUTES.friends, label: 'Friends', short: 'Friends', icon: Users, group: 'COMMUNITY' },
  { to: ROUTES.rankings, label: 'Leaderboards', short: 'Rankings', icon: Trophy, group: 'COMMUNITY' },
  { to: ROUTES.history, label: 'Match history', short: 'History', icon: History, group: 'COMMUNITY' },
  { to: ROUTES.profile, label: 'Profile', short: 'Profile', icon: UserRound, group: 'ACCOUNT' },
  { to: ROUTES.settings, label: 'Settings', short: 'Settings', icon: Settings, group: 'ACCOUNT' },
]

const MOBILE_TAB_PATHS: string[] = [
  ROUTES.home,
  ROUTES.games,
  ROUTES.friends,
  ROUTES.rankings,
  ROUTES.profile,
]

/** Mobile bottom navigation, in the order defined by the product spec. */
export const MOBILE_TABS: NavItem[] = MOBILE_TAB_PATHS.flatMap((to) =>
  NAV_ITEMS.filter((item) => item.to === to),
)

/** Mobile overflow menu: everything not on the bottom bar. */
export const MOBILE_MENU: NavItem[] = NAV_ITEMS.filter((item) => !MOBILE_TAB_PATHS.includes(item.to))

const PREFIX_TITLES: [string, string][] = [
  [`${ROUTES.games}/`, 'Game details'],
  [ROOM_PATH_PREFIX, 'Match'],
  [`${ROUTES.history}/`, 'Match details'],
  [ROUTES.notifications, 'Notifications'],
  [ROUTES.login, 'Sign in'],
  [ROUTES.reset, 'Reset password'],
]

export function titleFor(pathname: string): string {
  const exact = NAV_ITEMS.find((item) => item.to === pathname)
  if (exact) return exact.label
  const prefix = PREFIX_TITLES.find(([start]) => pathname.startsWith(start))
  return prefix ? prefix[1] : 'Arena'
}
