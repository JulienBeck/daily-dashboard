import { useSyncExternalStore } from 'react'
import type { Prefs, PrefsUpdate } from '../shared/settings.js'
import { getPrefs, savePrefs } from './api.js'

export const STORED = {
  lang: 'dashboard-lang',
  sound: 'dashboard-sound',
  backdrop: 'profile-season',
  timerAsk: 'dashboard-timer-ask',
  hideCommits: 'dashboard-hide-commits',
} as const

type Key = keyof typeof STORED

const listeners = new Set<() => void>()
let remote = false

export function storedPref(key: Key): string | null {
  try {
    return localStorage.getItem(STORED[key])
  } catch {
    return null
  }
}

function keep(key: Key, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(STORED[key])
    else localStorage.setItem(STORED[key], value)
  } catch {
    return
  } finally {
    listeners.forEach((listener) => listener())
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePref(key: Key): string | null {
  return useSyncExternalStore(subscribe, () => storedPref(key))
}

const local: { [K in Key]: (value: NonNullable<Prefs[K]>) => string | null } = {
  lang: (value) => value,
  sound: (value) => (value ? 'on' : null),
  backdrop: (value) => value,
  timerAsk: (value) => (value ? null : 'off'),
  hideCommits: (value) => (value ? 'on' : null),
}

const fromLocal: { [K in Key]: (value: string | null) => Prefs[K] } = {
  lang: (value) => (value === 'de' || value === 'en' ? value : undefined),
  sound: (value) => (value === 'on' ? true : undefined),
  backdrop: (value) => value ?? undefined,
  timerAsk: (value) => (value === 'off' ? false : undefined),
  hideCommits: (value) => (value === 'on' ? true : undefined),
}

export function choosePref<K extends Key>(key: K, value: NonNullable<Prefs[K]>) {
  keep(key, local[key](value))
  if (remote) void savePrefs({ [key]: value }).catch(() => undefined)
}

export async function savePref<K extends Key>(key: K, value: NonNullable<Prefs[K]>) {
  keep(key, local[key](value))
  if (remote) await savePrefs({ [key]: value })
}

export const timerAsks = (stored: string | null) => stored !== 'off'

export async function syncPrefs(): Promise<boolean> {
  const view = await getPrefs()
  remote = view.canSave
  if (!remote) return false
  const missing: PrefsUpdate = {}
  for (const key of Object.keys(STORED) as Key[]) {
    const saved = view.prefs[key]
    if (saved !== undefined) keep(key, (local[key] as (value: typeof saved) => string | null)(saved))
    else if (fromLocal[key](storedPref(key)) !== undefined) Object.assign(missing, { [key]: fromLocal[key](storedPref(key)) })
  }
  if (Object.keys(missing).length) await savePrefs(missing)
  return true
}

export const forgetRemote = () => {
  remote = false
}
