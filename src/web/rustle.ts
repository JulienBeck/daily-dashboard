import { soundOn } from './sound.js'

export type Rustle = 'page' | 'parchment'

type Gesture = readonly [at: number, width: number, height: number]

interface Sound {
  seconds: number
  gestures: readonly Gesture[]
  crackles: number
  tail: number
  pitch: readonly [low: number, high: number]
  ring: readonly [short: number, long: number]
  swish: number
  sweep: readonly [from: number, to: number]
  landing: number
  thump: number
}

const SOUNDS: Record<Rustle, Sound> = {
  page: {
    seconds: 0.95,
    gestures: [
      [0.18, 0.08, 0.55],
      [0.42, 0.11, 1],
      [0.66, 0.07, 0.7],
      [0.82, 0.05, 0.3],
    ],
    crackles: 1400,
    tail: 3,
    pitch: [1200, 4500],
    ring: [0.00015, 0.0006],
    swish: 0.35,
    sweep: [400, 2000],
    landing: 0.68,
    thump: 0.5,
  },
  parchment: {
    seconds: 0.8,
    gestures: [
      [0.16, 0.07, 0.6],
      [0.38, 0.12, 1],
      [0.62, 0.1, 0.8],
    ],
    crackles: 650,
    tail: 4,
    pitch: [700, 3200],
    ring: [0.0004, 0.0015],
    swish: 0.2,
    sweep: [300, 1200],
    landing: 0.74,
    thump: 0.15,
  },
}

export const PEAK = 0.6

const activityOf = (gestures: readonly Gesture[], x: number) =>
  gestures.reduce((sum, [at, width, height]) => sum + height * Math.exp(-(((x - at) / width) ** 2)), 0)

function addCrackle(samples: Float32Array, start: number, sound: Sound, rate: number, random: () => number) {
  const sign = random() < 0.5 ? -1 : 1
  const amplitude = sign * random() ** sound.tail
  const [low, high] = sound.pitch
  const frequency = low * (high / low) ** random()
  const [short, long] = sound.ring
  const ring = short + (long - short) * random() ** 2
  const r = Math.exp(-1 / (ring * rate))
  const feedback = 2 * r * Math.cos((2 * Math.PI * frequency) / rate)
  const excite = Math.max(1, Math.round(0.00025 * rate))
  const end = Math.min(samples.length, start + Math.round(ring * 6 * rate))
  let previous = 0
  let before = 0
  for (let i = start; i < end; i++) {
    const t = i - start
    const kick = t < excite ? (random() * 2 - 1) * amplitude : 0
    const value = kick * (1 - r) * 4 + feedback * previous - r * r * before
    before = previous
    previous = value
    samples[i] += value
  }
}

function addSwish(samples: Float32Array, sound: Sound, rate: number, random: () => number) {
  const [from, to] = sound.sweep
  let low = 0
  let band = 0
  for (let i = 0; i < samples.length; i++) {
    const x = i / samples.length
    const tune = 2 * Math.sin((Math.PI * from * (to / from) ** x) / rate)
    const high = random() * 2 - 1 - low - 1.2 * band
    band += tune * high
    low += tune * band
    samples[i] += band * activityOf(sound.gestures, x) ** 1.5
  }
}

function addThump(samples: Float32Array, sound: Sound, rate: number, random: () => number) {
  const start = Math.round(sound.landing * samples.length)
  const length = Math.min(samples.length - start, Math.round(0.09 * rate))
  let smooth = 0
  for (let t = 0; t < length; t++) {
    const seconds = t / rate
    smooth += 0.04 * (random() * 2 - 1 - smooth)
    const body = Math.sin(2 * Math.PI * 85 * seconds) + 6 * smooth
    samples[start + t] += body * Math.exp(-seconds / 0.025) * Math.min(1, t / (0.002 * rate))
  }
}

const peakOf = (samples: Float32Array) => samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)

function levelOf(samples: Float32Array, share: number) {
  const sorted = Float32Array.from(samples, Math.abs).sort()
  return sorted[Math.floor(sorted.length * (1 - share))]
}

function crackles(sound: Sound, length: number, rate: number, random: () => number) {
  const samples = new Float32Array(length)
  const step = Math.round(0.012 * rate)
  let grip = 1
  for (let i = 0; i < length; i++) {
    if (i % step === 0) grip = 2.2 * random() ** 2
    const chance = (sound.crackles / rate) * activityOf(sound.gestures, i / length) * grip
    if (random() < chance) addCrackle(samples, i, sound, rate, random)
  }
  return samples
}

export function rustleSamples(kind: Rustle, rate: number, random: () => number = Math.random): Float32Array {
  const sound = SOUNDS[kind]
  const length = Math.round(sound.seconds * rate)
  const crackle = crackles(sound, length, rate, random)
  const swish = new Float32Array(length)
  addSwish(swish, sound, rate, random)
  const thump = new Float32Array(length)
  addThump(thump, sound, rate, random)
  const crackleLevel = levelOf(crackle, 0.005) || 1
  const swishLevel = peakOf(swish) || 1
  const thumpLevel = peakOf(thump) || 1
  const samples = Float32Array.from(crackle, (value, i) =>
    Math.tanh(value / crackleLevel + (sound.swish * swish[i]) / swishLevel + (sound.thump * thump[i]) / thumpLevel),
  )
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
