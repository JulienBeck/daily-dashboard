import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MapPayload } from '../../shared/map.js'
import '../questlog-fonts.css'
import '../questlog/questlog.css'
import type { Lang } from '../i18n.js'
import { rustle } from '../rustle.js'
import { fetchMap, inLanguage, knownMap } from './data.js'
import { MapView } from './MapView.js'
import { mapStrings } from './strings.js'

type State = { map: MapPayload } | { error: string } | null

/** Fetches the chart ahead of time, so it is there the moment it is opened. */
export function preload() {
  if (!knownMap()) fetchMap().catch(() => undefined)
}

interface Props {
  lang: Lang
  onClose: () => void
}

export default function MapOverlay({ lang, onClose }: Props) {
  const strings = useMemo(() => mapStrings(lang), [lang])
  const reducedMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])
  const [state, setState] = useState<State>(() => {
    const map = knownMap()
    return map ? { map } : null
  })

  useEffect(() => rustle('parchment'), [])

  useEffect(() => {
    let live = true
    fetchMap().then(
      (map) => live && setState((shown) => (shown && 'map' in shown && shown.map === map ? shown : { map })),
      (error: unknown) =>
        live && setState((shown) => (shown && 'map' in shown ? shown : { error: error instanceof Error ? error.message : String(error) })),
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const shown = state && 'map' in state ? inLanguage(state.map, lang) : null
  const title = shown ? shown.title : strings.loading

  return createPortal(
    <div className="ql ql-map" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ql-root">
        <div className="frame">
          <div className="portrait" aria-hidden="true" />
          <button type="button" className="btn ql-close" aria-label={strings.close} title={strings.close} onClick={onClose}>
            ×
          </button>
          <div className="titlebar">
            <h1>{shown ? title : null}</h1>
          </div>
          <div className="map-sheet">
            {shown ? (
              <MapView map={shown} strings={strings} reducedMotion={reducedMotion} />
            ) : (
              <p role="status" className="ql-map-status">
                {state && 'error' in state ? strings.failed(state.error) : strings.loading}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
