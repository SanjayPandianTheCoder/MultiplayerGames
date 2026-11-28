import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { STORAGE_KEYS } from '../config/constants'
import { safeStorage } from './storage'

interface Preferences {
  chat: boolean
  sound: boolean
  reducedMotion: boolean
  sidebarCollapsed: boolean
  worldMapView: 'globe' | 'flat'
  /** Player ids whose chat messages and reactions are hidden on this device. */
  muted: string[]
  set: (patch: Partial<Omit<Preferences, 'set' | 'toggleMute'>>) => void
  toggleMute: (id: string) => void
}

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      chat: true,
      sound: false,
      reducedMotion: false,
      sidebarCollapsed: false,
      worldMapView: 'globe',
      muted: [],
      set: (patch) => set(patch),
      toggleMute: (id) =>
        set((s) => ({ muted: s.muted.includes(id) ? s.muted.filter((x) => x !== id) : [...s.muted, id] })),
    }),
    { name: STORAGE_KEYS.preferences, storage: safeStorage },
  ),
)
