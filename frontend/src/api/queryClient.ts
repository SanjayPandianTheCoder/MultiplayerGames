import { QueryClient } from '@tanstack/react-query'
import { TIMING } from '../config/timing'

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: TIMING.queryStaleMs } },
})

/** Invalidate every query whose key starts with one of the given REST paths. */
export function invalidatePaths(...prefixes: string[]): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const head = query.queryKey[0]
      return typeof head === 'string' && prefixes.some((prefix) => head.startsWith(prefix))
    },
  })
}

export function invalidateAll(): Promise<void> {
  return queryClient.invalidateQueries()
}
