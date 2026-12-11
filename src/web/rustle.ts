import { soundOn } from './sound.js'

export type Rustle = 'page' | 'parchment'

type Gesture = readonly [at: number, width: number, height: number]

interface Sound {
  seconds: number
  gestures: readonly Gesture[]
  grains: number
  tail: number
  decay: readonly [short: number, long: number]
  band: readonly [low: number, high: number]
  hiss: number
  snap: { at: number; level: number; decay: number; band: readonly [low: number, high: number] }
}

const SOUNDS: Record<Rustle, Sound> = {
  page: {
    seconds: 0.6,
    gestures: [
      [0.1, 0.07, 0.9],
      [0.26, 0.06, 0.6],
      [0.52, 0.09, 0.75],
      [0.7, 0.05, 1],
    ],
    grains: 260,
    tail: 3,
    decay: [0.002, 0.03],
    band: [700, 9000],
    hiss: 0.3,
    snap: { at: 0.8, level: 3, decay: 0.022, band: [1500, 8000] },
  },
  parchment: {
    seconds: 0.6,
    gestures: [
      [0.15, 0.08, 0.7],
      [0.36, 0.1, 1],
      [0.58, 0.09, 0.8],
    ],
    grains: 180,
    tail: 2.5,
    decay: [0.003, 0.045],
    band: [600, 6000],
    hiss: 0.2,
    snap: { at: 0.8, level: 2.2, decay: 0.03, band: [900, 5000] },
  },
}

export const PEAK = 0.6

const activityOf = (gestures: readonly Gesture[], x: number) =>
  gestures.reduce((sum, [at, width, height]) => sum + height * Math.exp(-(((x - at) / width) ** 2)), 0)

function biquad(samples: Float32Array, kind: 'low' | 'high', frequency: number, rate: number) {
  const w = (2 * Math.PI * frequency) / rate
  const alpha = Math.sin(w) / Math.SQRT2
  const cos = Math.cos(w)
  const gain = kind === 'low' ? (1 - cos) / 2 : (1 + cos) / 2
  const [b0, b1, b2] = [gain, kind === 'low' ? 2 * gain : -2 * gain, gain]
  const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha]
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i]
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    ;[x2, x1, y2, y1] = [x1, x, y1, y]
    samples[i] = y
  }
  return samples
}

const banded = (samples: Float32Array, [low, high]: readonly [number, number], rate: number) =>
  biquad(biquad(biquad(biquad(samples, 'high', low, rate), 'high', low, rate), 'low', high, rate), 'low', high, rate)

function addGrain(samples: Float32Array, start: number, sound: Sound, rate: number, random: () => number) {
  const amplitude = random() ** sound.tail
  const [short, long] = sound.decay
  const decay = short * (long / short) ** (random() ** 1.5)
  const attack = 0.0004 * rate
  const end = Math.min(samples.length, start + Math.round(decay * 5 * rate))
  for (let i = start; i < end; i++) {
    const t = i - start
    samples[i] += (random() * 2 - 1) * amplitude * Math.min(1, t / attack) * Math.exp(-t / (decay * rate))
  }
}

function texture(sound: Sound, length: number, rate: number, random: () => number) {
  const samples = new Float32Array(length)
  const step = Math.round(0.012 * rate)
  let grip = 1
  for (let i = 0; i < length; i++) {
    const activity = activityOf(sound.gestures, i / length)
    if (i % step === 0) grip = 2.2 * random() ** 2
    if (random() < (sound.grains / rate) * activity * grip) addGrain(samples, i, sound, rate, random)
    samples[i] += (random() * 2 - 1) * sound.hiss * 0.12 * activity ** 2
  }
  return banded(samples, sound.band, rate)
}

function snap(sound: Sound, length: number, rate: number, random: () => number) {
  const samples = new Float32Array(length)
  const { at, decay } = sound.snap
  for (const [offset, weight] of [
    [0, 1],
    [0.007, 0.55],
  ] as const) {
    const start = Math.round(at * length + offset * rate)
    for (let i = start; i < length; i++) {
      const t = (i - start) / rate
      samples[i] += (random() * 2 - 1) * weight * Math.min(1, t / 0.0003) * Math.exp(-t / decay)
    }
  }
  return banded(samples, sound.snap.band, rate)
}

const peakOf = (samples: Float32Array) => samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)

function levelOf(samples: Float32Array, share: number) {
  const sorted = Float32Array.from(samples, Math.abs).sort()
  return sorted[Math.floor(sorted.length * (1 - share))]
}

export function rustleSamples(kind: Rustle, rate: number, random: () => number = Math.random): Float32Array {
  const sound = SOUNDS[kind]
  const length = Math.round(sound.seconds * rate)
  const rustling = texture(sound, length, rate, random)
  const snapping = snap(sound, length, rate, random)
  const rustleLevel = levelOf(rustling, 0.005) || 1
  const snapLevel = peakOf(snapping) || 1
  const samples = Float32Array.from(rustling, (value, i) => Math.tanh(0.8 * (0.5 * (value / rustleLevel) + (sound.snap.level * snapping[i]) / snapLevel)))
  const fade = Math.round(0.015 * rate)
  for (let i = 0; i < fade; i++) samples[length - 1 - i] *= i / fade
  const loudest = peakOf(samples)
  if (loudest > 0) for (let i = 0; i < length; i++) samples[i] = (samples[i] / loudest) * PEAK
  return samples
}

let context: AudioContext | null = null
let lastPlayed = Number.NEGATIVE_INFINITY

export const QUIET_MS = 250

export function rustle(kind: Rustle) {
  if (!soundOn()) return
  const now = performance.now()
  if (now - lastPlayed < QUIET_MS) return
  lastPlayed = now
  try {
    context ??= new window.AudioContext()
    void context.resume().catch(() => undefined)
    const samples = rustleSamples(kind, context.sampleRate)
    const buffer = context.createBuffer(1, samples.length, context.sampleRate)
    buffer.copyToChannel(samples, 0)
    const source = context.createBufferSource()
    source.buffer = buffer
    const gain = context.createGain()
    gain.gain.value = 0.7
    source.connect(gain).connect(context.destination)
    source.start()
  } catch {
    context = null
  }
}

export function forgetRustle() {
  context = null
  lastPlayed = Number.NEGATIVE_INFINITY
}
