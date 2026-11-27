import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '../components/common/ErrorBoundary'
import { Skeleton } from '../components/common/States'
import { useViewport } from '../hooks/useViewport'
import { DesktopLayout } from '../layouts/DesktopLayout'
import { MobileLayout } from '../layouts/MobileLayout'
import { useGameSession } from '../stores/session'

const HomePage = lazy(() => import('../pages/HomePage'))
const ExplorePage = lazy(() => import('../pages/ExplorePage'))
const GameDetailPage = lazy(() => import('../pages/GameDetailPage'))
const SoloWordLadder = lazy(() => import('../games/word-ladder/SoloWordLadder'))
const Codebreaker = lazy(() => import('../games/number-guessing/Codebreaker'))
const LobbyPage = lazy(() => import('../features/lobby/LobbyPage'))
const RoomPage = lazy(() => import('../features/rooms/RoomPage'))
const FriendsPage = lazy(() => import('../features/friends/FriendsPage'))
const RankingsPage = lazy(() => import('../features/leaderboard/RankingsPage'))
const HistoryPage = lazy(() => import('../pages/HistoryPage'))
const MatchDetailPage = lazy(() => import('../pages/MatchDetailPage'))
const NotificationsPage = lazy(() => import('../features/notifications/NotificationsPage'))
const ProfilePage = lazy(() => import('../pages/ProfilePage'))
const SettingsPage = lazy(() => import('../pages/SettingsPage'))
const AuthPage = lazy(() => import('../features/auth/AuthPage'))
const ResetPasswordPage = lazy(() => import('../features/auth/ResetPasswordPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])
  return null
}

function PageRoutes() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Skeleton label="Loading page" />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/games" element={<ExplorePage />} />
          <Route path="/games/word-ladder/solo" element={<SoloWordLadder />} />
          <Route path="/games/number-guessing/solo" element={<Codebreaker />} />
          <Route path="/games/:slug" element={<GameDetailPage />} />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/rankings" element={<RankingsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/history/:id" element={<MatchDetailPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/reset" element={<ResetPasswordPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

/** Player-facing shell. Only the presentation switches with the viewport; shared state stays in stores. */
export function PlayerRoutes() {
  const { isMobile } = useViewport()
  const playing = useGameSession((s) => s.playing)
  const content = (
    <>
      <ScrollToTop />
      <PageRoutes />
    </>
  )
  if (isMobile) return <MobileLayout inGame={playing}>{content}</MobileLayout>
  return <DesktopLayout inGame={playing}>{content}</DesktopLayout>
}
