import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { toast } from 'sonner'
import { ENDPOINTS, REFRESH_COOKIE_ENDPOINT_PREFIX } from '../config/api'
import { env } from '../config/env'
import { useAuth } from '../stores/auth'
import type { AuthResponse } from '../types'
import { invalidateAll, invalidatePaths, queryClient } from './queryClient'

const HTTP_UNAUTHORIZED = 401
const HTTP_CONFLICT = 409
const FALLBACK_NETWORK_ERROR = 'Unable to contact the arena.'
const FALLBACK_ERROR = 'Something went wrong.'

export const api = axios.create({ baseURL: env.apiBaseUrl, withCredentials: true })

type RetryableConfig = InternalAxiosRequestConfig & { retried?: boolean }

export function authenticate(data: AuthResponse): Promise<void> {
  useAuth.setState({ user: data.user, token: data.accessToken, ready: true })
  return invalidateAll()
}

export function signOutLocally(): void {
  useAuth.setState({ user: null, token: '', ready: true })
  queryClient.clear()
}

let refreshing: Promise<boolean> | null = null

/** Exchange the HTTP-only refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= api
    .post<AuthResponse>(ENDPOINTS.authRefresh)
    .then(async (response) => {
      await authenticate(response.data)
      return true
    })
    .catch(() => {
      useAuth.setState({ user: null, token: '', ready: true })
      return false
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

api.interceptors.request.use((config) => {
  const token = useAuth.getState().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

function shouldRetry(error: AxiosError): boolean {
  const config = error.config as RetryableConfig | undefined
  if (!config || config.retried) return false
  if (error.response?.status !== HTTP_UNAUTHORIZED) return false
  if (config.url?.startsWith(REFRESH_COOKIE_ENDPOINT_PREFIX)) return false
  return useAuth.getState().user !== null
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (shouldRetry(error)) {
      const config = error.config as RetryableConfig
      config.retried = true
      if (await refreshSession()) return api(config)
    }
    // Conflicts are usually "already in room X": refresh the current-room banner so the player can see it.
    if (error.response?.status === HTTP_CONFLICT)
      invalidatePaths(ENDPOINTS.currentRoom).catch(() => undefined)
    throw error
  },
)

interface ErrorBody {
  error?: string
}

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError<ErrorBody>(error)) return error.response?.data?.error ?? FALLBACK_NETWORK_ERROR
  if (error instanceof Error) return cleanHubMessage(error.message)
  return FALLBACK_ERROR
}

/** SignalR prefixes server errors with transport details; show only the human message. */
function cleanHubMessage(message: string): string {
  const marker = 'HubException: '
  const index = message.lastIndexOf(marker)
  return index >= 0 ? message.slice(index + marker.length) : message
}

export function showError(error: unknown): void {
  toast.error(errorMessage(error))
}
