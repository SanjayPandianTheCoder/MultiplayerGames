import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Skeleton } from '../components/common/States'
import { AdminLayout } from '../layouts/AdminLayout'

const DashboardPage = lazy(() => import('./DashboardPage'))
const GamesAdminPage = lazy(() => import('./games/GamesAdminPage'))
const UsersAdminPage = lazy(() => import('./UsersAdminPage'))
const MatchesAdminPage = lazy(() => import('./MatchesAdminPage'))
const ReportsAdminPage = lazy(() => import('./ReportsAdminPage'))
const SettingsAdminPage = lazy(() => import('./SettingsAdminPage'))
const AuditAdminPage = lazy(() => import('./AuditAdminPage'))

/** Admin portal routes, mounted at /admin/* outside the player shell. */
export default function AdminRoutes() {
  return (
    <Suspense fallback={<Skeleton label="Loading admin portal" />}>
      <Routes>
        <Route element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="games" element={<GamesAdminPage />} />
          <Route path="users" element={<UsersAdminPage />} />
          <Route path="matches" element={<MatchesAdminPage />} />
          <Route path="reports" element={<ReportsAdminPage />} />
          <Route path="settings" element={<SettingsAdminPage />} />
          <Route path="audit" element={<AuditAdminPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
