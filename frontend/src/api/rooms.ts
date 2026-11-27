import { ENDPOINTS, endpoint } from '../config/api'
import type { Room, RoomMode, Settings } from '../types'
import { api } from './client'

export interface CreateRoomRequest {
  game: string
  capacity: number
  mode: RoomMode
  settings: Settings
}

export async function createRoom(request: CreateRoomRequest): Promise<Room> {
  const { data } = await api.post<Room>(ENDPOINTS.rooms, request)
  return data
}

export async function joinRoomByCode(code: string): Promise<Room> {
  const { data } = await api.post<Room>(ENDPOINTS.joinRoom, { code: code.trim().toUpperCase() })
  return data
}

export type RoomOperation =
  'leave' | 'ready' | 'unready' | 'start' | 'transfer' | 'kick' | 'rematch' | 'surrender'

export async function roomOperation(code: string, op: RoomOperation, target?: string): Promise<void> {
  await api.post(endpoint.roomOp(code, op), null, { params: { target } })
}
