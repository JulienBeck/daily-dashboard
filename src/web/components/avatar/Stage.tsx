import { type RefObject, useEffect, useRef, useState } from 'react'
import type { Body, Slot } from '../../../shared/avatar.js'
import type { SeasonKey } from '../../../shared/types.js'
import { useText } from '../../i18n.js'
import type { Stage as Handle } from './scene.js'
import { modelUrl } from './urls.js'
import { type Hand, holding, visibleParts, type Worn } from './wardrobe.js'

export const STAGE_TEXT = {
  de: { loading: 'Figur wird geladen …', failed: '3D-Ansicht nicht verfügbar' },
  en: { loading: 'Loading figure …', failed: '3D view not available' },
}

export type StageState = 'loading' | 'ready' | 'failed'

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export function Stage({
  body,
  worn,
  title,
  focus,
  season = 'winter',
  spotlight = null,
  onState,
}: {
  body: Body
  worn: Worn
  title: string
  focus?: RefObject<HTMLElement | null>
  season?: SeasonKey
  /** The slot whose part of the figure the camera moves up to. */
  spotlight?: Slot | null
  onState?: (state: StageState) => void
}) {
  const t = useText(STAGE_TEXT)
  const host = useRef<HTMLDivElement>(null)
  const handle = useRef<Handle | null>(null)
  const [state, setState] = useState<StageState>('loading')
  const parts = [...visibleParts(worn)].sort().join(' ')
  const hands = [...holding(worn)].sort().join('')

  useEffect(() => {
    let live = true
    let made: Handle | null = null
    setState('loading')
    import('./scene.js')
      .then((module) => module.createStage(host.current!, modelUrl(body), still(), focus?.current ?? null, season))
      .then((stage) => {
        made = stage
        if (!live) return stage.dispose()
        handle.current = stage
        setState('ready')
      })
      .catch((error: unknown) => {
        console.error('Spielfigur:', error)
        if (live) setState('failed')
      })
    return () => {
      live = false
      handle.current = null
      made?.dispose()
    }
  }, [body, focus, season])

  useEffect(() => {
    onState?.(state)
  }, [state, onState])

  useEffect(() => {
    if (state === 'ready') handle.current?.show(new Set(parts.split(' ')), new Set(hands.split('') as Hand[]))
  }, [parts, hands, state])

  useEffect(() => {
    if (state === 'ready') handle.current?.spotlight(spotlight)
  }, [spotlight, state])

  return (
    <div role="img" aria-label={title} className="relative size-full">
      <div ref={host} data-stage className="size-full cursor-gauntlet-grab touch-none active:cursor-gauntlet-grabbing" />
      {state === 'ready' || onState ? null : (
        <p className="absolute inset-0 m-0 grid place-items-center text-center text-[12px] text-muted">
          {state === 'loading' ? t.loading : t.failed}
        </p>
      )}
    </div>
  )
}
