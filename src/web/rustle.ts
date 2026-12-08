export type Rustle = 'page' | 'parchment'

interface Sound {
  seconds: number
  bumps: readonly (readonly [at: number, width: number, height: number])[]
  crackles: number
  click: number
  band: number
  q: number
}

const SOUNDS: Record<Rustle, Sound> = {
  page: {
    seconds: 0.6,
    bumps: [
      [0.22, 0.09, 0.7],
      [0.55, 0.14, 1],
    ],
    crackles: 260,
    click: 0.0012,
    band: 3200,
    q: 0.6,
  },
  parchment: {
    seconds: 0.45,
    bumps: [
      [0.3, 0.12, 0.6],
      [0.6, 0.1, 1],
    ],
    crackles: 520,
    click: 0.0025,
    band: 1700,
    q: 0.9,
  },
}

export const PEAK = 0.6

export function rustleSamples(kind: Rustle, rate: number, random: () => number = Math.random): Float32Array {
  const sound = SOUNDS[kind]
  const length = Math.round(sound.seconds * rate)
  const samples = new Float32Array(length)
  const crackleChance = sound.crackles / rate
  const decay = Math.exp(-1 / (sound.click * rate))
  let click = 0
  let previous = 0
  let high = 0
  for (let i = 0; i < length; i++) {
    const x = i / length
    const envelope = sound.bumps.reduce((sum, [at, width, height]) => sum + height * Math.exp(-(((x - at) / width) ** 2)), 0)
    if (random() < crackleChance) click = (random() < 0.5 ? -1 : 1) * (0.5 + random())
    click *= decay
    const noise = random() * 2 - 1
    high = 0.85 * (high + noise - previous)
    previous = noise
    samples[i] = (0.35 * high + click) * envelope
  }
  const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  if (loudest > 0) for (let i = 0; i < length; i++) samples[i] = (samples[i] / loudest) * PEAK
  return samples
}

let context: AudioContext | null = null
let lastPlayed = Number.NEGATIVE_INFINITY

export const QUIET_MS = 250

export function rustle(kind: Rustle) {
  const now = performance.now()
  if (now - lastPlayed < QUIET_MS) return
  lastPlayed = now
  try {
    context ??= new window.AudioContext()
    void context.resume().catch(() => undefined)
    const sound = SOUNDS[kind]
    const samples = rustleSamples(kind, context.sampleRate)
    const buffer = context.createBuffer(1, samples.length, context.sampleRate)
    buffer.copyToChannel(samples, 0)
    const source = context.createBufferSource()
    source.buffer = buffer
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = sound.band
    filter.Q.value = sound.q
    const gain = context.createGain()
    gain.gain.value = 0.5
    source.connect(filter).connect(gain).connect(context.destination)
    source.start()
  } catch {
    context = null
  }
}

export function forgetRustle() {
  context = null
  lastPlayed = Number.NEGATIVE_INFINITY
}
