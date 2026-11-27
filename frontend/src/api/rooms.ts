import { ENDPOINTS, endpoint } from '../config/api'
import type { BotLevel, Room, RoomMode, Settings } from '../types'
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

export interface PracticeRequest {
  game: string
  capacity: number
  level: BotLevel
  settings: Settings
}

/** "Play vs computer": a private room where bots fill every other seat, started straight away. */
export async function startPractice(request: PracticeRequest): Promise<Room> {
  const { data } = await api.post<Room>(`${ENDPOINTS.rooms}/practice`, request)
  return data
}

/** Seats a computer player (host only). Remove one with the `kick` operation. */
export async function addBot(code: string, level: BotLevel): Promise<void> {
  await api.post(endpoint.roomOp(code, 'bots'), { level })
}

export async function roomOperation(code: string, op: RoomOperation, target?: string): Promise<void> {
  await api.post(endpoint.roomOp(code, op), null, { params: { target } })
}
