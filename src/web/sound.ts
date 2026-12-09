import { useCallback, useState } from 'react'

export const STORED_SOUND = 'dashboard-sound'

export function soundOn(): boolean {
  try {
    return localStorage.getItem(STORED_SOUND) === 'on'
  } catch {
    return false
  }
}

export function setSoundOn(on: boolean) {
  if (on) localStorage.setItem(STORED_SOUND, 'on')
  else localStorage.removeItem(STORED_SOUND)
}

export function useSound(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(soundOn)
  const choose = useCallback((next: boolean) => {
    setSoundOn(next)
    setOn(next)
  }, [])
  return [on, choose]
}
