import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetRustle, PLAYBACK, QUIET_MS, recordingBytes, rustle } from './rustle.js'
import { setSoundOn } from './sound.js'

describe('recordingBytes', () => {
  it('carries the recording inside the page as an mp3', () => {
    const bytes = new Uint8Array(recordingBytes())

    expect(bytes.length).toBeGreaterThan(10000)
    expect(String.fromCharCode(...bytes.slice(0, 3))).toBe('ID3')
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

  function stubAudio(decode: (bytes: ArrayBuffer) => Promise<unknown> = () => Promise.resolve(sheet)) {
    const start = vi.fn()
    const resume = vi.fn(() => Promise.resolve())
    const decodeAudioData = vi.fn(decode)
    const played: { buffer: unknown; rate: number }[] = []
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
      destination,
      resume,
      decodeAudioData,
      createBufferSource: () => {
        const source = {
          ...node(),
          buffer: null as unknown,
          playbackRate: { value: 1 },
          start: () => {
            start()
            played.push({ buffer: source.buffer, rate: source.playbackRate.value })
          },
        }
        return source
      },
      createGain: () => ({ ...node(), gain: { value: 0 } }),
    } satisfies Partial<Record<keyof AudioContext, unknown>>
    vi.stubGlobal('AudioContext', function () {
      return fake
    })
    return { start, resume, decodeAudioData, played, routed, destination }
  }

  const sheet = { duration: 1 }

  it('plays the embedded recording without fetching anything and wakes the context', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { start, resume, decodeAudioData, played, routed, destination } = stubAudio()

    rustle('page')

    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))
    expect(resume).toHaveBeenCalledTimes(1)
    expect(new Uint8Array(decodeAudioData.mock.calls[0][0])).toEqual(new Uint8Array(recordingBytes()))
    expect(played).toEqual([{ buffer: sheet, rate: 1 }])
    expect(routed.at(-1)).toBe(destination)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('unrolls parchment slower and deeper than a newspaper page', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const { played } = stubAudio()

    rustle('page')
    clock.mockReturnValue(1000 + QUIET_MS)
    rustle('parchment')

    await vi.waitFor(() => expect(played).toHaveLength(2))
    expect(played.map(({ rate }) => rate)).toEqual([PLAYBACK.page, PLAYBACK.parchment])
    expect(PLAYBACK.parchment).toBeLessThan(PLAYBACK.page)
  })

  it('decodes the recording once and reuses it', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const { decodeAudioData, start } = stubAudio()

    rustle('page')
    clock.mockReturnValue(1000 + QUIET_MS)
    rustle('page')

    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2))
    expect(decodeAudioData).toHaveBeenCalledTimes(1)
  })

  it('stays silent when the recording cannot be decoded and tries again next time', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    let fails = true
    const { decodeAudioData, start } = stubAudio(() => (fails ? Promise.reject(new Error('codec')) : Promise.resolve(sheet)))

    rustle('page')
    await vi.waitFor(() => expect(decodeAudioData).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()

    fails = false
    clock.mockReturnValue(1000 + QUIET_MS)
    rustle('page')
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))
    expect(decodeAudioData).toHaveBeenCalledTimes(2)
  })

  it('stays quiet when opened twice in a row', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const { start } = stubAudio()

    rustle('page')
    clock.mockReturnValue(1000 + QUIET_MS - 1)
    rustle('parchment')
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))

    clock.mockReturnValue(1000 + QUIET_MS)
    rustle('parchment')
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2))
  })

  it('stays silent until someone switches the sound on', async () => {
    localStorage.clear()
    const { start, decodeAudioData } = stubAudio()

    rustle('page')
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()
    expect(decodeAudioData).not.toHaveBeenCalled()

    setSoundOn(true)
    rustle('page')
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))
  })

  it('does nothing in a browser without audio', () => {
    vi.stubGlobal('AudioContext', undefined)

    expect(() => rustle('page')).not.toThrow()
  })
})
