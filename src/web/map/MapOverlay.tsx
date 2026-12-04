import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { MapPayload } from '../../shared/map.js'
import { getMap } from '../api.js'
import '../questlog-fonts.css'
import '../questlog/questlog.css'
import type { Lang } from '../questlog/strings.js'
import { MapView } from './MapView.js'
import { mapStrings } from './strings.js'

type State = { map: MapPayload } | { error: string } | null

interface Props {
  lang: Lang
  onClose: () => void
}

export default function MapOverlay({ lang, onClose }: Props) {
  const strings = useMemo(() => mapStrings(lang), [lang])
  const reducedMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])
  const [state, setState] = useState<State>(null)

  useEffect(() => {
    let live = true
    getMap().then(
      (map) => live && setState({ map }),
      (error: unknown) => live && setState({ error: error instanceof Error ? error.message : String(error) }),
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

  const title = state && 'map' in state ? state.map.title : strings.loading

  return createPortal(
    <div className="ql ql-map" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ql-root">
        <div className="frame">
          <div className="portrait" aria-hidden="true" />
          <button type="button" className="btn ql-close" aria-label={strings.close} title={strings.close} onClick={onClose}>
            ×
          </button>
          <div className="titlebar">
            <h1>{state && 'map' in state ? title : null}</h1>
          </div>
          <div className="map-sheet">
            {state && 'map' in state ? (
              <MapView map={state.map} strings={strings} reducedMotion={reducedMotion} />
            ) : (
              <p role="status" className="ql-map-status">
                {state ? strings.failed(state.error) : strings.loading}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
