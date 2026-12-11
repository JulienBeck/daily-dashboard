import { choosePref, STORED, storedPref, usePref } from './prefs.js'

export const STORED_SOUND = STORED.sound

export const soundOn = (): boolean => storedPref('sound') === 'on'

export const setSoundOn = (on: boolean) => choosePref('sound', on)

export function useSound(): [boolean, (on: boolean) => void] {
  return [usePref('sound') === 'on', setSoundOn]
}
