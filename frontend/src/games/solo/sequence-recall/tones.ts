import { usePreferences } from '../../../stores/preferences'

/** One note per pad, from a major pentatonic scale so any order sounds pleasant. */
export const PAD_FREQUENCIES = [392, 440, 523.25, 659.25] as const

const VOLUME = 0.08
const ERROR_FREQUENCY = 147

type AudioContextCtor = new () => AudioContext

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor: AudioContextCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
  if (!Ctor) return null
  try {
    context ??= new Ctor()
    if (context.state === 'suspended') void context.resume()
    return context
  } catch {
    return null
  }
}

function tone(frequency: number, seconds: number, type: OscillatorType): void {
  if (!usePreferences.getState().sound) return
  const ctx = audio()
  if (!ctx) return
  const start = ctx.currentTime
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(VOLUME, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(start + seconds + 0.02)
}

/** Plays a pad's note for `ms` milliseconds, when sound effects are on in Settings. */
export function playPadTone(pad: number, ms: number): void {
  const frequency = PAD_FREQUENCIES[pad]
  if (frequency !== undefined) tone(frequency, Math.max(0.08, ms / 1000), 'triangle')
}

/** Low buzz for a wrong pad. */
export function playErrorTone(): void {
  tone(ERROR_FREQUENCY, 0.4, 'sawtooth')
}
