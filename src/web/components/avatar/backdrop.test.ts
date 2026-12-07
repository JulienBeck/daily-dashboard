import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { readBackdrop, seasonOf, useBackdrop } from './backdrop.js'

beforeEach(() => {
  localStorage.clear()
})

describe('readBackdrop', () => {
  it('follows the season it is now until the player picks one', () => {
    expect(readBackdrop()).toBe('current')
  })

  it('ignores what it does not know', () => {
    localStorage.setItem('profile-season', 'monsoon')

    expect(readBackdrop()).toBe('current')
  })
})

describe('seasonOf', () => {
  it('builds the city for the picked season, or the one it is now', () => {
    expect(seasonOf('summer', 'winter')).toBe('summer')
    expect(seasonOf('current', 'winter')).toBe('winter')
  })
})

describe('useBackdrop', () => {
  it('remembers the pick for the next visit', () => {
    const { result } = renderHook(() => useBackdrop())

    act(() => result.current[1]('autumn'))

    expect(result.current[0]).toBe('autumn')
    expect(readBackdrop()).toBe('autumn')
    expect(renderHook(() => useBackdrop()).result.current[0]).toBe('autumn')
  })
})
