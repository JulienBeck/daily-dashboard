import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPrefs, savePrefs } from './api.js'
import { choosePref, forgetRemote, STORED, syncPrefs, usePref } from './prefs.js'

vi.mock('./api.js', () => ({ getPrefs: vi.fn(), savePrefs: vi.fn() }))

const answer = (view: Awaited<ReturnType<typeof getPrefs>>) => vi.mocked(getPrefs).mockResolvedValue(view)

beforeEach(() => {
  localStorage.clear()
  vi.mocked(savePrefs).mockReset().mockResolvedValue({ canSave: true, prefs: {}, quiet: false })
})

afterEach(() => forgetRemote())

describe('syncPrefs', () => {
  it('takes what the server keeps over what this browser remembers', async () => {
    localStorage.setItem(STORED.lang, 'de')
    localStorage.setItem(STORED.sound, 'on')
    answer({ canSave: true, prefs: { lang: 'en', sound: false, backdrop: 'winter' }, quiet: false })

    expect(await syncPrefs()).toBe(true)

    expect(localStorage.getItem(STORED.lang)).toBe('en')
    expect(localStorage.getItem(STORED.sound)).toBeNull()
    expect(localStorage.getItem(STORED.backdrop)).toBe('winter')
    expect(savePrefs).not.toHaveBeenCalled()
  })

  it('hands up once what only this browser knows', async () => {
    localStorage.setItem(STORED.lang, 'en')
    localStorage.setItem(STORED.sound, 'on')
    localStorage.setItem(STORED.backdrop, 'summer')
    answer({ canSave: true, prefs: { backdrop: 'winter' }, quiet: false })

    await syncPrefs()

    expect(savePrefs).toHaveBeenCalledExactlyOnceWith({ lang: 'en', sound: true })
  })

  it('stays in the browser for whoever is not signed in', async () => {
    localStorage.setItem(STORED.lang, 'en')
    answer({ canSave: false, prefs: {}, quiet: false })

    expect(await syncPrefs()).toBe(false)
    choosePref('sound', true)

    expect(savePrefs).not.toHaveBeenCalled()
    expect(localStorage.getItem(STORED.sound)).toBe('on')
  })
})

describe('choosePref', () => {
  it('saves a choice for the person once signed in, and tells every reader', async () => {
    answer({ canSave: true, prefs: {}, quiet: false })
    await syncPrefs()
    const { result } = renderHook(() => usePref('backdrop'))

    act(() => choosePref('backdrop', 'autumn'))
    act(() => choosePref('sound', false))

    expect(result.current).toBe('autumn')
    expect(savePrefs).toHaveBeenCalledWith({ backdrop: 'autumn' })
    expect(savePrefs).toHaveBeenCalledWith({ sound: false })
    expect(localStorage.getItem(STORED.sound)).toBeNull()
  })
})
