import { endpoint } from '../config/api'
import type { Game } from '../types'
import { api } from './client'

export interface VisibilityPatch {
  visible: boolean
  featured: boolean
  order: number
}

export interface AvailabilityPatch {
  enabled: boolean
  comingSoon: boolean
  maintenance: boolean
}

export async function updateGame(game: Game): Promise<void> {
  await api.patch(endpoint.admin(`games/${game.id}`), game)
}

export async function updateVisibility(id: string, patch: VisibilityPatch): Promise<void> {
  await api.patch(endpoint.admin(`games/${id}/visibility`), patch)
}

export async function updateAvailability(id: string, patch: AvailabilityPatch): Promise<void> {
  await api.patch(endpoint.admin(`games/${id}/availability`), patch)
}

export async function updateUser(id: string, field: 'status' | 'role', value: string): Promise<void> {
  await api.patch(endpoint.admin(`users/${id}/${field}`), { value })
}

export async function cancelMatch(id: string, reason: string): Promise<void> {
  await api.post(endpoint.admin(`matches/${id}/cancel`), { value: reason })
}

export async function resolveReport(id: string): Promise<void> {
  await api.post(endpoint.admin(`reports/${id}/resolve`))
}

export async function updateSettings(settings: Record<string, unknown>): Promise<void> {
  await api.patch(endpoint.admin('settings'), settings)
}
