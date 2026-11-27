import { ENDPOINTS, endpoint } from '../config/api'
import { api } from './client'

export type FriendOperation =
  'request' | 'accept' | 'reject' | 'cancel' | 'remove' | 'block' | 'unblock' | 'invite' | 'report'

export interface FriendRequestBody {
  user: string
  room?: string
  message?: string
}

export async function friendOperation(op: FriendOperation, body: FriendRequestBody): Promise<void> {
  await api.post(endpoint.friendOp(op), body)
}

export function reportPlayer(user: string, message: string): Promise<void> {
  return friendOperation('report', { user, message })
}

export async function markNotificationsRead(): Promise<void> {
  await api.post(ENDPOINTS.notificationsRead)
}
