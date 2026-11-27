import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { STORAGE_KEYS } from '../config/constants'

interface Preferences {
  chat: boolean
  sound: boolean
  reducedMotion: boolean
  sidebarCollapsed: boolean
  /** Player ids whose chat messages and reactions are hidden on this device. */
  muted: string[]
  set: (patch: Partial<Omit<Preferences, 'set' | 'toggleMute'>>) => void
  toggleMute: (id: string) => void
}

const safeStorage = createJSONStorage(() => {
  try {
    return window.localStorage
  } catch {
    // Storage can be blocked (private mode, sandboxed frames). Fall back to an in-memory store.
    const memory = new Map<string, string>()
    return {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v)
      },
      removeItem: (k: string) => {
        memory.delete(k)
      },
    }
  }
})

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      chat: true,
      sound: false,
      reducedMotion: false,
      sidebarCollapsed: false,
      muted: [],
      set: (patch) => set(patch),
      toggleMute: (id) =>
        set((s) => ({ muted: s.muted.includes(id) ? s.muted.filter((x) => x !== id) : [...s.muted, id] })),
    }),
    { name: STORAGE_KEYS.preferences, storage: safeStorage },
  ),
)
