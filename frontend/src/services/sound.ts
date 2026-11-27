import { usePreferences } from '../stores/preferences'

export type SoundKind = 'move' | 'turn' | 'win' | 'lose' | 'goal' | 'save' | 'notify'

interface Tone {
  frequency: number
  duration: number
}

const TONES: Record<SoundKind, Tone[]> = {
  move: [{ frequency: 660, duration: 0.06 }],
  turn: [{ frequency: 520, duration: 0.08 }],
  notify: [
    { frequency: 740, duration: 0.07 },
    { frequency: 988, duration: 0.09 },
  ],
  win: [
    { frequency: 523, duration: 0.1 },
    { frequency: 659, duration: 0.1 },
    { frequency: 784, duration: 0.18 },
  ],
  lose: [
    { frequency: 392, duration: 0.14 },
    { frequency: 311, duration: 0.2 },
  ],
  goal: [
    { frequency: 587, duration: 0.08 },
    { frequency: 880, duration: 0.2 },
  ],
  save: [{ frequency: 220, duration: 0.18 }],
}

const VOLUME = 0.06

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  context ??= new AudioContext()
  return context
}

/** Play a short synthesized blip when sound effects are enabled in Settings (off by default). */
export function playSound(kind: SoundKind): void {
  if (!usePreferences.getState().sound) return
  const ctx = audio()
  if (!ctx) return
  let start = ctx.currentTime
  for (const tone of TONES[kind]) {
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.frequency.value = tone.frequency
    gain.gain.setValueAtTime(VOLUME, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(start)
    oscillator.stop(start + tone.duration)
    start += tone.duration
  }
}
