import { toast } from 'sonner'
import { showError } from '../api/client'
import { useApiQuery } from '../api/hooks'
import { invalidatePaths } from '../api/queryClient'
import { ENDPOINTS, endpoint } from '../config/api'

export function useAdminQuery<T>(path: string) {
  return useApiQuery<T>(endpoint.admin(path))
}

/** Run an admin mutation, refresh admin data (and the public catalog), and report the outcome. */
export async function adminMutation(action: () => Promise<void>, success = 'Saved'): Promise<boolean> {
  try {
    await action()
    await invalidatePaths(ENDPOINTS.admin, ENDPOINTS.games)
    toast.success(success)
    return true
  } catch (error) {
    showError(error)
    return false
  }
}
