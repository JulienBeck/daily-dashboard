import type { MapPayload } from '../../shared/map.js'
import { getMap } from '../api.js'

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

/** The chart as last fetched, to show at once while a fresh copy is on its way. */
export const knownMap = () => latest

/** Drops what was fetched; for tests that each want a sea of their own. */
export function forgetMap() {
  latest = null
  pending = null
}
