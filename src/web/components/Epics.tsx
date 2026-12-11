import { useEffect, useRef, useState } from 'react'
import type { EpicRow } from '../../shared/types.js'
import { useText } from '../i18n.js'
import { IconEpic, IconPencil } from '../icons.js'

const TEXT = {
  de: {
    fallback: 'Theme dieses Quartals',
    rename: 'Theme ändern – gilt für alle, leer setzt auf die Konfiguration zurück',
    notSaved: (reason: string) => `Nicht gespeichert: ${reason}`,
    noEpics: 'Keine Epics gefunden.',
  },
  en: {
    fallback: "This quarter's theme",
    rename: 'Change the theme – applies to everyone, empty resets it to the configuration',
    notSaved: (reason: string) => `Not saved: ${reason}`,
    noEpics: 'No epics found.',
  },
}

const LANE_COLOUR: Record<EpicRow['lane'], string> = {
  done: 'var(--step-2)',
  doing: 'var(--accent)',
  todo: 'var(--ink-muted)',
}

interface HeadlineProps {
  text: string | null
  onSave?: (name: string | null) => Promise<void>
}

export function Headline({ text, onSave }: HeadlineProps) {
  const t = useText(TEXT)
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState<{ name: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const shown = (pending ? pending.name : text) ?? t.fallback

  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])

  const commit = (value: string) => {
    setEditing(false)
    const name = value.trim() || null
    if (!onSave || name === text) return
    setPending({ name })
    setError(null)
    onSave(name).then(
      () => setPending(null),
      (failure: unknown) => {
        setPending(null)
        setError(failure instanceof Error ? failure.message : String(failure))
      },
    )
  }

  if (!onSave) {
    return <h2 className="text-[17px] font-semibold tracking-tight text-ink">{shown}</h2>
  }

  if (editing) {
    return (
      <input
        ref={input}
        defaultValue={text ?? ''}
        placeholder={t.fallback}
        aria-label={t.fallback}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit(event.currentTarget.value)
          if (event.key === 'Escape') setEditing(false)
        }}
        className="w-full rounded border border-accent/60 bg-card px-1.5 py-0.5 text-[13px] font-semibold text-ink outline-none"
      />
    )
  }

  return (
    <h2 className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={t.rename}
        className="group flex items-center justify-center gap-2 text-[17px] font-semibold tracking-tight text-ink"
      >
        {shown}
        <IconPencil className="text-sm text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </button>
      {error ? (
        <span role="alert" className="text-[10px] font-normal text-serious">
          {t.notSaved(error)}
        </span>
      ) : null}
    </h2>
  )
}

interface Props {
  headline: string | null
  onSaveHeadline?: (name: string | null) => Promise<void>
  rows: EpicRow[]
  jql: string | null
  error: string | null
  onOpen?: (key: string) => void
}

export function Epics({ headline, onSaveHeadline, rows, jql, error, onOpen }: Props) {
  const t = useText(TEXT)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative flex items-center justify-center">
        <Headline text={headline} onSave={onSaveHeadline} />
        {jql ? (
          <span
            title={jql}
            className="num absolute right-0 cursor-help rounded border border-white/10 px-1 text-[9px] text-muted"
          >
            JQL
          </span>
        ) : null}
      </div>

      {error ? (
        <p className="text-[11px] text-serious">{error}</p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-muted">{t.noEpics}</p>
      ) : (
        <ul className="flex flex-wrap items-stretch justify-center gap-2" role="list">
          {rows.map((epic) => (
            <li key={epic.key} className="min-w-0 max-w-[calc((100%-1.5rem)/4)] flex-1 basis-0">
              <a
                href={epic.webUrl}
                target="_blank"
                rel="noreferrer"
                title={`${epic.key} · ${epic.status}`}
                onClick={(event) => {
                  if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
                  event.preventDefault()
                  onOpen(epic.key)
                }}
                className="parchment flex h-full min-w-0 items-start gap-2 rounded-md border border-white/10 border-l-2 bg-card px-2.5 py-1.5 no-underline hover:border-white/25"
                style={{ borderLeftColor: LANE_COLOUR[epic.lane] }}
              >
                <IconEpic
                  className="shrink-0 translate-y-0.5 text-[13px]"
                  style={{ color: LANE_COLOUR[epic.lane] }}
                />
                <span className="min-w-0">
                  <span className="num block text-[9px] tracking-wide text-muted">{epic.key}</span>
                  <span
                    className={`block text-[12px] leading-snug ${
                      epic.lane === 'done' ? 'text-muted' : 'text-ink'
                    }`}
                  >
                    {epic.summary}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
