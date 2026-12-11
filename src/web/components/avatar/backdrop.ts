import { choosePref, storedPref, usePref } from '../../prefs.js'
import { SEASONS } from '../../../shared/season.js'
import type { SeasonKey } from '../../../shared/types.js'

/** Which season the city behind the figure shows: the one it is now, or a fixed one. */
export type Backdrop = SeasonKey | 'current'

const isBackdrop = (value: unknown): value is Backdrop =>
  value === 'current' || SEASONS.some((season) => season.key === value)

/** The choice this browser remembers; the season it is now if there is none. */
export function readBackdrop(): Backdrop {
  const stored = storedPref('backdrop')
  return isBackdrop(stored) ? stored : 'current'
}

/** The season to build the city for, given the choice and the season it is now. */
export const seasonOf = (backdrop: Backdrop, current: SeasonKey): SeasonKey =>
  backdrop === 'current' ? current : backdrop

/** The remembered choice, and the way to change it for good. */
export function useBackdrop(): [Backdrop, (choice: Backdrop) => void] {
  const stored = usePref('backdrop')
  return [isBackdrop(stored) ? stored : 'current', chooseBackdrop]
}

const chooseBackdrop = (choice: Backdrop) => choosePref('backdrop', choice)
