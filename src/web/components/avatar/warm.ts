import type { SeasonKey } from '../../../shared/types.js'
import { getEquipment } from '../../api.js'
import { readBackdrop, seasonOf } from './backdrop.js'
import { modelUrl } from './urls.js'
import { rememberBody } from './useEquipment.js'

/**
 * Loads the figure and builds the city while the dashboard is idle, so the
 * profile opens without waiting. Failures stay quiet here: opening the profile
 * tries again and shows what went wrong. Returns the way to call it off.
 * Builds the season the player picked for the city, `season` if none.
 */
export function warmStage(season: SeasonKey): () => void {
  // nothing to prepare where there is no WebGL 2, and nothing to gain in tests
  if (typeof WebGL2RenderingContext === 'undefined') return () => undefined
  let cancelled = false
  const work = () => {
    Promise.resolve()
      .then(() => getEquipment())
      .then(async ({ body }) => {
        rememberBody(body)
        if (cancelled) return
        const scene = await import('./scene.js')
        if (!cancelled) await scene.prepareStage(modelUrl(body), seasonOf(readBackdrop(), season))
      })
      .catch(() => undefined)
  }
  // Safari has no idle callback; a short delay keeps the start of the page free
  if (typeof window.requestIdleCallback === 'function') {
    const idle = window.requestIdleCallback(work, { timeout: 5000 })
    return () => {
      cancelled = true
      window.cancelIdleCallback(idle)
    }
  }
  const later = window.setTimeout(work, 2500)
  return () => {
    cancelled = true
    window.clearTimeout(later)
  }
}
