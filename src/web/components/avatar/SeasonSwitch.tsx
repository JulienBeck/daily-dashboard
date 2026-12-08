import { useEffect, useId, useRef, useState } from 'react'
import { SEASONS } from '../../../shared/season.js'
import type { SeasonKey } from '../../../shared/types.js'
import { useLang, useText } from '../../i18n.js'
import { SEASON_NAMES } from '../../seasonNames.js'
import type { Backdrop } from './backdrop.js'

const TEXT = {
  de: { season: 'Jahreszeit', group: 'Jahreszeit der Stadt', current: (season: string) => `Aktuell (${season})` },
  en: { season: 'Season', group: 'Season of the city', current: (season: string) => `Current (${season})` },
}

/**
 * A small switch for the season of the city behind the figure: it shows only the
 * pick, and a click unfolds the choice of the season it is now or a fixed one.
 */
export function SeasonSwitch({
  value,
  current,
  onChange,
}: {
  value: Backdrop
  /** The season it is now, which "Aktuell" follows. */
  current: SeasonKey
  onChange: (value: Backdrop) => void
}) {
  const t = useText(TEXT)
  const names = SEASON_NAMES[useLang()]
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  const nameOf = (choice: Backdrop) => (choice === 'current' ? t.current(names[current]) : names[choice])
  const choices: Backdrop[] = ['current', ...SEASONS.map((season) => season.key)]

  useEffect(() => {
    if (!open) return
    const down = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return (
    <div ref={box} className="pointer-events-auto relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((shown) => !shown)}
        className="flex items-center gap-1.5 rounded-md border border-white/10 bg-black/60 px-2 py-1 text-[11px] text-ink-2 backdrop-blur-[2px] hover:text-ink"
      >
        <span className="text-muted">{t.season}</span>
        <span className="text-ink">{nameOf(value)}</span>
        <span aria-hidden="true" className={`text-[9px] text-muted transition-transform ${open ? 'rotate-180' : ''}`}>
          ▼
        </span>
      </button>
      {open ? (
        <div id={id} role="group" aria-label={t.group} className="panel absolute top-full left-0 z-20 mt-1 grid min-w-full gap-0.5 p-1">
          {choices.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={value === choice}
              onClick={() => {
                onChange(choice)
                setOpen(false)
              }}
              className="rounded px-2 py-1 text-left text-[11px] whitespace-nowrap text-ink-2 hover:bg-white/10 hover:text-ink aria-pressed:bg-white/15 aria-pressed:text-ink"
            >
              {nameOf(choice)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
