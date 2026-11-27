import { create } from 'zustand'

export type NetworkStatus = 'Idle' | 'Connecting' | 'Connected' | 'Reconnecting' | 'Disconnected'

export const useNetwork = create<{ status: NetworkStatus }>()(() => ({ status: 'Idle' }))
