import { useCallback, useState } from 'react'
import { SEASONS } from '../../../shared/season.js'
import type { SeasonKey } from '../../../shared/types.js'

/** Which season the city behind the figure shows: the one it is now, or a fixed one. */
export type Backdrop = SeasonKey | 'current'

const KEY = 'profile-season'

const isBackdrop = (value: unknown): value is Backdrop =>
  value === 'current' || SEASONS.some((season) => season.key === value)

/** The choice this browser remembers; the season it is now if there is none. */
export function readBackdrop(): Backdrop {
  try {
    const stored = localStorage.getItem(KEY)
    return isBackdrop(stored) ? stored : 'current'
  } catch {
    return 'current'
  }
}

/** The season to build the city for, given the choice and the season it is now. */
export const seasonOf = (backdrop: Backdrop, current: SeasonKey): SeasonKey =>
  backdrop === 'current' ? current : backdrop

/** The remembered choice, and the way to change it for good. */
export function useBackdrop(): [Backdrop, (choice: Backdrop) => void] {
  const [backdrop, setBackdrop] = useState(readBackdrop)
  const choose = useCallback((choice: Backdrop) => {
    try {
      localStorage.setItem(KEY, choice)
    } catch {
      // private windows may refuse; the choice still holds until the page reloads
    }
    setBackdrop(choice)
  }, [])
  return [backdrop, choose]
}
