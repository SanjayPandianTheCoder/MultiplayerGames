import { createJSONStorage } from 'zustand/middleware'

/** localStorage for persisted stores, or an in-memory fallback where storage is blocked. */
export const safeStorage = createJSONStorage(() => {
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
