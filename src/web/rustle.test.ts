import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetRustle, PEAK, QUIET_MS, rustle, rustleSamples } from './rustle.js'
import { setSoundOn } from './sound.js'

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const RATE = 48000

const rms = (samples: Float32Array, from: number, to: number) => {
  const part = samples.slice(Math.round(from * samples.length), Math.round(to * samples.length))
  return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length)
}

function kurtosis(samples: Float32Array) {
  const square = samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length
  const fourth = samples.reduce((sum, value) => sum + value ** 4, 0) / samples.length
  return fourth / square ** 2
}

const crossings = (samples: Float32Array) => samples.filter((value, i) => i > 0 && Math.sign(value) !== Math.sign(samples[i - 1])).length

function lows(samples: Float32Array) {
  const width = Math.round(0.005 * RATE)
  let sum = 0
  return Float32Array.from(samples, (value, i) => {
    sum += value - (i >= width ? samples[i - width] : 0)
    return sum / width
  })
}

describe('rustleSamples', () => {
  it('lasts as long as a page is opened or a chart unrolled', () => {
    expect(rustleSamples('page', RATE, seeded(1))).toHaveLength(28800)
    expect(rustleSamples('parchment', RATE, seeded(1))).toHaveLength(28800)
  })

  it('peaks at the set level and starts and ends in silence', () => {
    for (const kind of ['page', 'parchment'] as const) {
      const samples = rustleSamples(kind, RATE, seeded(2))
      const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)

      expect(loudest).toBeCloseTo(PEAK, 5)
      expect(rms(samples, 0, 0.02)).toBeLessThan(0.01)
      expect(rms(samples, 0.98, 1)).toBeLessThan(0.01)
    }
  })

  it('crackles in single snaps instead of hissing evenly', () => {
    for (const seed of [3, 4, 5]) {
      expect(kurtosis(rustleSamples('page', RATE, seeded(seed)))).toBeGreaterThan(14)
      expect(kurtosis(rustleSamples('parchment', RATE, seeded(seed)))).toBeGreaterThan(14)
    }
  })

  it('crackles grain by grain while it rustles, not as an even hiss', () => {
    const onsets = (samples: Float32Array) => {
      const width = Math.round(0.002 * RATE)
      const energy = Array.from({ length: Math.floor(samples.length / width) }, (_, i) => rms(samples, (i * width) / samples.length, ((i + 1) * width) / samples.length))
      return energy.filter((value, i) => i >= 3 && value > 0.01 && value > ((energy[i - 1]! + energy[i - 2]! + energy[i - 3]!) / 3) * 3).length
    }
    for (const seed of [3, 4, 5, 6, 7]) {
      for (const kind of ['page', 'parchment'] as const) {
        const samples = rustleSamples(kind, RATE, seeded(seed))
        expect(onsets(samples.slice(Math.round(0.05 * samples.length), Math.round(0.75 * samples.length)))).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it('stays audible as a whole instead of one loud snap and a faint rest', () => {
    for (const seed of [3, 4, 5, 6]) {
      expect(rms(rustleSamples('page', RATE, seeded(seed)), 0, 1)).toBeGreaterThan(0.06)
      expect(rms(rustleSamples('parchment', RATE, seeded(seed)), 0, 1)).toBeGreaterThan(0.06)
    }
  })

  it('rustles in bursts, as fingers grip and let go of the newspaper', () => {
    for (const seed of [3, 4, 5, 6]) {
      const samples = rustleSamples('page', RATE, seeded(seed))
      const window = Math.round(0.01 * RATE)
      const energies: number[] = []
      for (let i = Math.round(0.3 * samples.length); i + window < 0.6 * samples.length; i += window) {
        energies.push(samples.slice(i, i + window).reduce((sum, value) => sum + value * value, 0))
      }
      const mean = energies.reduce((sum, value) => sum + value, 0) / energies.length
      const spread = Math.sqrt(energies.reduce((sum, value) => sum + (value - mean) ** 2, 0) / energies.length)

      expect(spread / mean).toBeGreaterThan(0.8)
    }
  })

  it('sounds brighter on newspaper than on parchment', () => {
    for (const seed of [6, 7, 8]) {
      expect(crossings(rustleSamples('page', RATE, seeded(seed)))).toBeGreaterThan(crossings(rustleSamples('parchment', RATE, seeded(seed))) * 1.2)
    }
  })

  it('crackles in the bright band of real paper, without the ring of a tuned click or a boom below', () => {
    const pitchOf = (samples: Float32Array) => {
      const slope = samples.reduce((sum, value, i) => (i > 0 ? sum + (value - samples[i - 1]) ** 2 : sum), 0)
      const energy = samples.reduce((sum, value) => sum + value ** 2, 0)
      return (Math.sqrt(slope / energy) * RATE) / (2 * Math.PI)
    }
    for (const seed of [3, 4, 5, 6, 7, 8]) {
      const page = rustleSamples('page', RATE, seeded(seed))
      const parchment = rustleSamples('parchment', RATE, seeded(seed))

      expect(pitchOf(page)).toBeGreaterThan(3500)
      expect(pitchOf(page)).toBeLessThan(6500)
      expect(pitchOf(parchment)).toBeGreaterThan(2000)
      expect(pitchOf(parchment)).toBeLessThan(4500)
      for (const samples of [page, parchment]) expect(rms(lows(lows(samples)), 0, 1)).toBeLessThan(rms(samples, 0, 1) * 0.05)
    }
  })

  it('snaps open just before it ends, louder than the rustling before', () => {
    for (const seed of [9, 10, 11]) {
      for (const kind of ['page', 'parchment'] as const) {
        const samples = rustleSamples(kind, RATE, seeded(seed))

        expect(rms(samples, 0.79, 0.84)).toBeGreaterThan(rms(samples, 0.05, 0.75) * 2.5)
      }
    }
  })
})

describe('rustle', () => {
  beforeEach(() => setSoundOn(true))

  afterEach(() => {
    localStorage.clear()
    forgetRustle()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function stubAudio() {
    const start = vi.fn()
    const resume = vi.fn(() => Promise.resolve())
    const copied: Float32Array[] = []
    const routed: unknown[] = []
    const node = () =>
      ({
        connect: (next: unknown) => {
          routed.push(next)
          return next
        },
      }) satisfies Partial<Record<keyof AudioNode, unknown>>
    const destination = {}
    const fake = {
      sampleRate: 8000,
      destination,
      resume,
      createBuffer: () => ({ copyToChannel: (samples: Float32Array) => copied.push(samples) }),
      createBufferSource: () => ({ ...node(), start }),
      createGain: () => ({ ...node(), gain: { value: 0 } }),
    } satisfies Partial<Record<keyof AudioContext, unknown>>
    vi.stubGlobal('AudioContext', function () {
      return fake
    })
    return { start, resume, copied, routed, destination }
  }

  it('plays the sheet at the rate of the speakers and wakes the context', () => {
    const { start, resume, copied, routed, destination } = stubAudio()

    rustle('page')

    expect(start).toHaveBeenCalledTimes(1)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(copied.map((samples) => samples.length)).toEqual([4800])
    expect(routed.at(-1)).toBe(destination)
  })

  it('stays quiet when opened twice in a row', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const { start } = stubAudio()

    rustle('page')
    clock.mockReturnValue(1000 + QUIET_MS - 1)
    rustle('parchment')
    expect(start).toHaveBeenCalledTimes(1)

    clock.mockReturnValue(1000 + QUIET_MS)
    rustle('parchment')
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('stays silent until someone switches the sound on', () => {
    localStorage.clear()
    const { start } = stubAudio()

    rustle('page')
    expect(start).not.toHaveBeenCalled()

    setSoundOn(true)
    rustle('page')
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a browser without audio', () => {
    vi.stubGlobal('AudioContext', undefined)

    expect(() => rustle('page')).not.toThrow()
  })
})
