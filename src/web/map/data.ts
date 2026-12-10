import type { MapPayload } from '../../shared/map.js'
import { getMap } from '../api.js'
import type { Lang } from '../i18n.js'

let latest: MapPayload | null = null
let pending: Promise<MapPayload> | null = null

/**
 * Fetches the chart, sharing one request between everyone who asks while it is under way. An unchanged
 * chart comes back as the very same object, so whatever was worked out for it can be kept.
 */
export function fetchMap(): Promise<MapPayload> {
  pending ??= getMap().then(
    (map) => {
      pending = null
      if (!latest || JSON.stringify(latest) !== JSON.stringify(map)) latest = map
      return latest
    },
    (error: unknown) => {
      pending = null
      throw error
    },
  )
  return pending
}

const translated = new WeakMap<MapPayload, Map<Lang, MapPayload>>()

export function inLanguage(map: MapPayload, lang: Lang): MapPayload {
  const known = translated.get(map) ?? new Map<Lang, MapPayload>()
  translated.set(map, known)
  const cached = known.get(lang)
  if (cached) return cached
  const shown = {
    ...map,
    title: map.titles?.[lang] ?? map.title,
    islands: map.islands.map((island) => ({ ...island, label: island.labels?.[lang] ?? island.label })),
  }
  known.set(lang, shown)
  return shown
}

/** The chart as last fetched, to show at once while a fresh copy is on its way. */
export const knownMap = () => latest

/** Drops what was fetched; for tests that each want a sea of their own. */
export function forgetMap() {
  latest = null
  pending = null
}
