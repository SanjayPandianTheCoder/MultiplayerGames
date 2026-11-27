import { NavLink, Outlet } from 'react-router-dom'
import {
  ArrowLeft,
  ClipboardList,
  Flag,
  Gamepad2,
  LayoutDashboard,
  ScrollText,
  Settings,
  Shield,
  Swords,
  Users,
} from 'lucide-react'
import { NetworkBanner } from '../components/common/NetworkBanner'
import { SignInGate } from '../components/common/SignInGate'
import { EmptyState, Skeleton } from '../components/common/States'
import { BRAND } from '../config/constants'
import { ROUTES, paths } from '../config/routes'
import { isAdmin, useAuth } from '../stores/auth'

export const ADMIN_SECTIONS = [
  { path: '', label: 'Dashboard', icon: LayoutDashboard },
  { path: 'games', label: 'Games', icon: Gamepad2 },
  { path: 'users', label: 'Users', icon: Users },
  { path: 'matches', label: 'Matches', icon: Swords },
  { path: 'reports', label: 'Reports', icon: Flag },
  { path: 'settings', label: 'Platform settings', icon: Settings },
  { path: 'audit', label: 'Audit log', icon: ScrollText },
] as const

function AdminNav() {
  return (
    <aside className="adminNav" aria-label="Administration">
      <div className="adminBrand">
        <Shield aria-hidden />
        <span>
          {BRAND} <small>Admin</small>
        </span>
      </div>
      <nav>
        {ADMIN_SECTIONS.map((section) => (
          <NavLink key={section.path} to={paths.admin(section.path)} end={section.path === ''}>
            <section.icon size={17} aria-hidden />
            <span>{section.label}</span>
          </NavLink>
        ))}
      </nav>
      <NavLink className="adminBack" to={ROUTES.home}>
        <ArrowLeft size={16} aria-hidden />
        <span>Back to arena</span>
      </NavLink>
    </aside>
  )
}

/** Separate, protected layout for /admin with its own navigation. The API enforces the same roles. */
export function AdminLayout() {
  const user = useAuth((s) => s.user)
  const ready = useAuth((s) => s.ready)
  if (!ready) return <Skeleton label="Loading admin portal" />
  if (!user) return <SignInGate message="Sign in with an administrator account." />
  if (!isAdmin(user)) {
    return (
      <EmptyState icon={<ClipboardList aria-hidden />}>
        Administrator access is required. <NavLink to={ROUTES.home}>Return home</NavLink>
      </EmptyState>
    )
  }
  return (
    <div className="adminShell">
      <AdminNav />
      <div className="adminMain">
        <NetworkBanner />
        <main id="main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
