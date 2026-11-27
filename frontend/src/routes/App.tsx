import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Toaster } from 'sonner'
import { refreshSession } from '../api/client'
import { Skeleton } from '../components/common/States'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useHubLifecycle } from '../signalr/useHubLifecycle'
import { PlayerRoutes } from './PlayerRoutes'

const AdminRoutes = lazy(() => import('../admin/AdminRoutes'))

function useSessionRestore(): void {
  useEffect(() => {
    refreshSession().catch(() => undefined)
  }, [])
}

/** Application root: session restore, the single hub connection, motion preference and top-level routes. */
export function App() {
  useSessionRestore()
  useHubLifecycle()
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    document.documentElement.classList.toggle('reduceMotion', reduceMotion)
  }, [reduceMotion])
  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <a className="skipLink" href="#main">
        Skip to content
      </a>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<Skeleton label="Loading admin portal" />}>
              <AdminRoutes />
            </Suspense>
          }
        />
        <Route path="*" element={<PlayerRoutes />} />
      </Routes>
      <Toaster theme="dark" richColors position="top-center" closeButton />
    </MotionConfig>
  )
}
