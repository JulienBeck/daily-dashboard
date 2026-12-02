import { useEffect, useMemo, useState } from 'react'
import type { MapPayload } from '../../shared/map.js'
import { getMap } from '../api.js'
import '../questlog-fonts.css'
import { pickLang } from '../questlog/strings.js'
import { MapView } from './MapView.js'
import { mapStrings } from './strings.js'
import { coverOpener } from './window.js'

type State = { map: MapPayload } | { error: string } | null

export default function MapPage() {
  const strings = useMemo(() => mapStrings(pickLang(window.location.search, navigator.language)), [])
  const reducedMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, [])
  const [state, setState] = useState<State>(null)

  useEffect(() => {
    coverOpener(window, window.opener as Window | null)
    getMap().then(
      (map) => setState({ map }),
      (error: unknown) => setState({ error: error instanceof Error ? error.message : String(error) }),
    )
  }, [])

  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: '#2a1d0c' }}>
      {state && 'map' in state ? (
        <MapView map={state.map} strings={strings} reducedMotion={reducedMotion} />
      ) : (
        <p role="status" style={{ fontFamily: 'Caudex, Georgia, serif', color: '#f4e7c5', fontSize: 20 }}>
          {state ? strings.failed(state.error) : strings.loading}
        </p>
      )}
      <button
        type="button"
        onClick={() => window.close()}
        aria-label={strings.close}
        title={strings.close}
        className="absolute top-3 right-3 rounded px-2 text-xl leading-none"
        style={{ fontFamily: 'Caudex, Georgia, serif', color: '#3a2608', background: 'rgba(244,231,197,0.8)', border: '1px solid #3a2608' }}
      >
        ×
      </button>
    </div>
  )
}
