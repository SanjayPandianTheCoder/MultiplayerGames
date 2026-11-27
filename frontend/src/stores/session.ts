import { create } from 'zustand'

/** Tracks whether the player is in active gameplay so layouts can hide navigation. */
export const useGameSession = create<{ playing: boolean }>()(() => ({ playing: false }))
