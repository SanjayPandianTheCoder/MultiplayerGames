import { create } from 'zustand'
import { ADMIN_ROLES } from '../config/constants'
import type { User } from '../types'

interface AuthState {
  user: User | null
  token: string
  /** True once the initial silent refresh has completed (successfully or not). */
  ready: boolean
}

export const useAuth = create<AuthState>()(() => ({ user: null, token: '', ready: false }))

export function isAdmin(user: User | null): boolean {
  return !!user && (ADMIN_ROLES as readonly string[]).includes(user.role)
}
