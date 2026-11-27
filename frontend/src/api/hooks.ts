import { useQuery } from '@tanstack/react-query'
import { api } from './client'

interface ApiQueryOptions {
  enabled?: boolean
  refetchInterval?: number
}

/** GET a REST path with TanStack Query. The path is the query key, so invalidation can match on it. */
export function useApiQuery<T>(path: string | null, options: ApiQueryOptions = {}) {
  const enabled = path !== null && (options.enabled ?? true)
  return useQuery<T | null>({
    queryKey: [path ?? ''],
    queryFn: async () => {
      const { data } = await api.get<T>(path ?? '')
      return data ?? null
    },
    enabled,
    refetchInterval: options.refetchInterval,
  })
}

/** Build a query string from defined, non-empty values. */
export function withQuery(
  path: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `${path}?${text}` : path
}
