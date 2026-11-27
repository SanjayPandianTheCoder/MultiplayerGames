import type { ReactNode } from 'react'
import { CircleAlert, RefreshCw } from 'lucide-react'

export function EmptyState({ children, icon }: Readonly<{ children: ReactNode; icon?: ReactNode }>) {
  return (
    <output className="empty">
      {icon}
      <div>{children}</div>
    </output>
  )
}

interface ErrorStateProps {
  message: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: Readonly<ErrorStateProps>) {
  return (
    <div className="empty error" role="alert">
      <CircleAlert aria-hidden />
      <div>{message}</div>
      {onRetry && (
        <button type="button" onClick={onRetry}>
          <RefreshCw aria-hidden />
          Retry
        </button>
      )}
    </div>
  )
}

interface SkeletonProps {
  variant?: 'cards' | 'rows' | 'block'
  count?: number
  label?: string
}

const DEFAULT_SKELETON_COUNT = 3

export function Skeleton({
  variant = 'block',
  count = DEFAULT_SKELETON_COUNT,
  label = 'Loading',
}: Readonly<SkeletonProps>) {
  const items = Array.from({ length: count }, (_, index) => index)
  return (
    <output className={`skeletonGroup ${variant}`} aria-busy="true" aria-label={label}>
      {items.map((item) => (
        <span key={item} className="skeleton" />
      ))}
    </output>
  )
}

interface QueryStateProps {
  isLoading: boolean
  isError: boolean
  errorMessage: string
  onRetry?: () => void
  variant?: SkeletonProps['variant']
}

/** Renders the loading or error placeholder for a query, or null once data is available. */
export function QueryState({
  isLoading,
  isError,
  errorMessage,
  onRetry,
  variant,
}: Readonly<QueryStateProps>) {
  if (isError) return <ErrorState message={errorMessage} onRetry={onRetry} />
  if (isLoading) return <Skeleton variant={variant} />
  return null
}
