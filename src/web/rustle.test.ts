import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetRustle, PEAK, QUIET_MS, rustle, rustleSamples } from './rustle.js'

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const rms = (samples: Float32Array, from: number, to: number) =>
  Math.sqrt(samples.slice(from, to).reduce((sum, value) => sum + value * value, 0) / (to - from))

describe('rustleSamples', () => {
  it('lasts as long as the sheet is turned', () => {
    expect(rustleSamples('page', 48000, seeded(1))).toHaveLength(28800)
    expect(rustleSamples('parchment', 48000, seeded(1))).toHaveLength(21600)
  })

  it('peaks at the set level and fades in and out without a click', () => {
    const samples = rustleSamples('page', 48000, seeded(2))
    const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)

    expect(loudest).toBeCloseTo(PEAK, 5)
    expect(Math.abs(samples[0])).toBeLessThan(0.01)
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.01)
  })

  it('swells twice, as a sheet is lifted and laid down', () => {
    const samples = rustleSamples('page', 48000, seeded(3))
    const part = (x: number) => Math.round(x * samples.length)
    const lift = rms(samples, part(0.18), part(0.26))
    const gap = rms(samples, part(0.36), part(0.4))
    const lay = rms(samples, part(0.5), part(0.6))

    expect(lift).toBeGreaterThan(gap * 1.3)
    expect(lay).toBeGreaterThan(lift)
  })

  it('crackles more on parchment than on paper', () => {
    const spikes = (samples: Float32Array) => samples.filter((value) => Math.abs(value) > PEAK * 0.5).length
    const rate = 48000

    expect(spikes(rustleSamples('parchment', rate, seeded(4)))).toBeGreaterThan(spikes(rustleSamples('page', rate, seeded(4))))
  })
})

describe('rustle', () => {
  afterEach(() => {
    forgetRustle()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function stubAudio() {
    const start = vi.fn()
    const resume = vi.fn(() => Promise.resolve())
    const created: string[] = []
    const node = () => ({ connect: (next: unknown) => next }) satisfies Partial<Record<keyof AudioNode, unknown>>
    const fake = {
      sampleRate: 8000,
      destination: {},
      resume,
      createBuffer: () => ({ copyToChannel: vi.fn() }),
      createBufferSource: () => ({ ...node(), start }),
      createBiquadFilter: () => ({
        ...node(),
        frequency: { value: 0 },
        Q: { value: 0 },
        set type(value: string) {
          created.push(value)
        },
      }),
      createGain: () => ({ ...node(), gain: { value: 0 } }),
    } satisfies Partial<Record<keyof AudioContext, unknown>>
    vi.stubGlobal('AudioContext', function () {
      return fake
    })
    return { start, resume, created }
  }

  it('plays through a band filter and wakes the context', () => {
    const { start, resume, created } = stubAudio()

    rustle('page')

    expect(start).toHaveBeenCalledTimes(1)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(created).toEqual(['bandpass'])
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

  it('does nothing in a browser without audio', () => {
    vi.stubGlobal('AudioContext', undefined)

    expect(() => rustle('page')).not.toThrow()
  })
})
