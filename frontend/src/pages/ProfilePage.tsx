import { Navigate, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { signOut } from '../api/auth'
import { showError } from '../api/client'
import { useApiQuery } from '../api/hooks'
import { Avatar } from '../components/common/Avatar'
import { PageHeading } from '../components/common/PageHeading'
import { Skeleton } from '../components/common/States'
import { ENDPOINTS } from '../config/api'
import { ROUTES, paths } from '../config/routes'
import { useAuth } from '../stores/auth'
import type { User } from '../types'
import { ChangePasswordForm } from './profile/ChangePasswordForm'
import { ProfileForm } from './profile/ProfileForm'
import { AchievementsPanel, StatsPanel } from './profile/ProgressPanels'

function ProfileContent({ user }: Readonly<{ user: User }>) {
  const navigate = useNavigate()
  const { data: me } = useApiQuery<User>(ENDPOINTS.me)
  const logout = async () => {
    try {
      await signOut()
      navigate(ROUTES.home)
    } catch (error) {
      showError(error)
    }
  }
  return (
    <>
      <div className="profileHeader panel">
        <Avatar name={user.name} avatar={user.avatar} size="lg" />
        <div>
          <h2>{user.name}</h2>
          <small className="muted">
            @{user.username} · {user.role}
          </small>
        </div>
        <button
          type="button"
          className="ghost"
          onClick={() => {
            logout().catch(showError)
          }}
        >
          <LogOut aria-hidden />
          Sign out
        </button>
      </div>
      <div className="twoColumn">
        <div>
          <StatsPanel stats={me?.stats ?? user.stats} />
          <AchievementsPanel />
        </div>
        <div>
          <ProfileForm key={user.id} user={user} />
          <ChangePasswordForm />
        </div>
      </div>
    </>
  )
}

export default function ProfilePage() {
  const user = useAuth((s) => s.user)
  const ready = useAuth((s) => s.ready)
  if (!ready) return <Skeleton />
  if (!user) return <Navigate to={paths.login(ROUTES.profile)} replace />
  return (
    <>
      <PageHeading label="PLAYER ACCOUNT" title="Your profile" />
      <ProfileContent user={user} />
    </>
  )
}
