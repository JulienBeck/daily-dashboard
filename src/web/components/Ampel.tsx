import { useState } from 'react'
import { AMPEL_ORDER, tally } from '../../shared/pipeline.js'
import type { AmpelState, PipelineRow } from '../../shared/types.js'
import { dateFormat, useLocale, useText } from '../i18n.js'
import { IconRefresh, STATUS_ICON, StatusWaiting } from '../icons.js'

const TEXT = {
  de: {
    state: { good: 'grün', warning: 'gelb', critical: 'rot', running: 'läuft', idle: 'ruhend' } as Record<AmpelState, string>,
    noPipeline: 'keine Pipeline',
    region: 'Pipeline-Ampel',
    waiting: 'wartet auf Freigabe',
    loading: 'Pipelines werden geladen …',
    reloadNow: 'Pipelines jetzt neu laden',
    reload: 'Pipelines neu laden',
  },
  en: {
    state: { good: 'green', warning: 'amber', critical: 'red', running: 'running', idle: 'idle' } as Record<AmpelState, string>,
    noPipeline: 'no pipeline',
    region: 'Pipeline status',
    waiting: 'waiting for approval',
    loading: 'Loading pipelines …',
    reloadNow: 'Reload pipelines now',
    reload: 'Reload pipelines',
  },
}

type Text = (typeof TEXT)['de']

const COLOR: Record<AmpelState, string> = {
  good: 'var(--good)',
  warning: 'var(--warning)',
  critical: 'var(--critical)',
  running: 'var(--running)',
  idle: 'var(--idle)',
}

const shortName = (fullPath: string) => fullPath.split('/').pop() ?? fullPath

const STAMP = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' } as const

const tooltip = (row: PipelineRow, t: Text, locale: string) =>
  [
    row.fullPath,
    `${t.state[row.state]} · ${row.ref}`,
    row.detail ?? (row.rawStatus || t.noPipeline),
    row.detail ? row.rawStatus : null,
    row.finishedAt ? dateFormat(locale, STAMP).format(new Date(row.finishedAt)) : null,
    row.author,
  ]
    .filter(Boolean)
    .join(' · ')

interface Props {
  rows: PipelineRow[]
  stale: boolean
  onRefresh: () => Promise<void>
}

export function Ampel({ rows, stale, onRefresh }: Props) {
  const t = useText(TEXT)
  const locale = useLocale()
  const [busy, setBusy] = useState(false)
  const counts = tally(rows.map((row) => row.state))
  const sorted = [...rows].sort(
    (a, b) => AMPEL_ORDER.indexOf(a.state) - AMPEL_ORDER.indexOf(b.state),
  )

  const refresh = () => {
    const done = () => setBusy(false)
    setBusy(true)
    void onRefresh().then(done, done)
  }

  return (
    <section
      className="panel flex shrink-0 items-center gap-5 py-2"
      aria-label={t.region}
      data-stale={stale ? 'true' : undefined}
    >
      <div className="flex items-center gap-3.5">
        {AMPEL_ORDER.filter((state) => counts[state] > 0).map((state) => {
          const Icon = STATUS_ICON[state]
          return (
            <div
              key={state}
              className="num flex items-baseline gap-1.5 text-[22px] font-bold"
              style={{ color: COLOR[state] }}
              title={`${counts[state]} ${t.state[state]}`}
            >
              {counts[state]}
              <Icon className="text-[13px]" title={t.state[state]} />
            </div>
          )
        })}
      </div>

      <ul className="flex flex-1 flex-wrap gap-1.5" role="list">
        {sorted.map((row) => {
          const Icon = row.waiting ? StatusWaiting : STATUS_ICON[row.state]
          return (
            <li key={row.fullPath}>
              <a
                href={row.webUrl ?? undefined}
                target="_blank"
                rel="noreferrer"
                title={tooltip(row, t, locale)}
                data-state={row.state}
                className={[
                  'flex items-center gap-1.5 rounded-full border bg-card px-2 py-1.5',
                  'text-[11px] leading-none text-ink no-underline',
                  row.state === 'critical' ? 'border-critical/60' : 'border-white/10',
                  row.state === 'running' ? 'border-dashed' : '',
                ].join(' ')}
              >
                <span
                  className={`grid size-3.5 shrink-0 place-items-center rounded-full text-[9px] text-plane ${
                    row.state === 'running' ? 'pulse' : ''
                  }`}
                  style={{ background: COLOR[row.state] }}
                >
                  <Icon title={row.waiting ? t.waiting : t.state[row.state]} />
                </span>
                {shortName(row.fullPath)}
              </a>
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={refresh}
        disabled={busy}
        aria-busy={busy}
        title={busy ? t.loading : t.reloadNow}
        className={[
          'grid size-7 shrink-0 place-items-center rounded-full border border-white/10 bg-card',
          'text-sm text-muted hover:text-ink disabled:cursor-progress disabled:hover:text-muted',
        ].join(' ')}
      >
        <IconRefresh className={busy ? 'spin' : undefined} title={t.reload} />
      </button>
    </section>
  )
}
