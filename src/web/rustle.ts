import { soundOn } from './sound.js'
import recording from './rustle.mp3?inline'

export type Rustle = 'page' | 'parchment'

export const PLAYBACK: Record<Rustle, number> = { page: 1, parchment: 0.85 }

export const QUIET_MS = 250

let context: AudioContext | null = null
let decoded: Promise<AudioBuffer> | null = null
let lastPlayed = Number.NEGATIVE_INFINITY

export function recordingBytes(): ArrayBuffer {
  const text = atob(recording.slice(recording.indexOf(',') + 1))
  return Uint8Array.from(text, (char) => char.charCodeAt(0)).buffer
}

function sheetFor(audio: AudioContext) {
  decoded ??= audio.decodeAudioData(recordingBytes()).catch((error: unknown) => {
    decoded = null
    throw error
  })
  return decoded
}

function play(audio: AudioContext, sheet: AudioBuffer, kind: Rustle) {
  const source = audio.createBufferSource()
  source.buffer = sheet
  source.playbackRate.value = PLAYBACK[kind]
  const gain = audio.createGain()
  gain.gain.value = 0.7
  source.connect(gain).connect(audio.destination)
  source.start()
}

export function rustle(kind: Rustle) {
  if (!soundOn()) return
  const now = performance.now()
  if (now - lastPlayed < QUIET_MS) return
  lastPlayed = now
  try {
    const audio = (context ??= new window.AudioContext())
    void audio.resume().catch(() => undefined)
    void sheetFor(audio).then(
      (sheet) => play(audio, sheet, kind),
      () => undefined,
    )
  } catch {
    context = null
  }
}

export function forgetRustle() {
  context = null
  decoded = null
  lastPlayed = Number.NEGATIVE_INFINITY
}
