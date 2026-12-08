import type { BurndownPayload, SprintInfo } from '../../shared/types.js'
import { useText } from '../i18n.js'
import { IconSprint } from '../icons.js'
import { BurndownChart, BurndownGap } from './Burndown.js'

const SEGMENTS = [
  { key: 'done' as const, color: 'var(--step-1)' },
  { key: 'doing' as const, color: 'var(--step-2)' },
  { key: 'open' as const, color: 'var(--step-3)' },
]

const TEXT = {
  de: {
    segment: { done: 'erledigt', doing: 'in Arbeit', open: 'offen' },
    unknown: 'Restlaufzeit unbekannt',
    daysLeft: (left: number | null, total: number | null) => `${left} von ${total} Arbeitstagen übrig`,
    days: 'Tage',
    byState: 'Story Points nach Zustand',
    noPoints: 'Keine Story Points gefunden',
    field: (field: string) => ` (Feld ${field})`,
    noField: ' — kein Schätzfeld ermittelt',
  },
  en: {
    segment: { done: 'done', doing: 'in progress', open: 'open' },
    unknown: 'Time left unknown',
    daysLeft: (left: number | null, total: number | null) => `${left} of ${total} workdays left`,
    days: 'Days',
    byState: 'Story points by state',
    noPoints: 'No story points found',
    field: (field: string) => ` (field ${field})`,
    noField: ' — no estimate field found',
  },
}

export function share(points: SprintInfo['points']) {
  const total = points.done + points.doing + points.open
  if (total === 0) return { done: 0, doing: 0, open: 0 }
  return {
    done: (points.done / total) * 100,
    doing: (points.doing / total) * 100,
    open: (points.open / total) * 100,
  }
}

export function timeLeftShare(sprint: SprintInfo): number | null {
  if (sprint.workdaysLeft == null || sprint.workdaysTotal == null || sprint.workdaysTotal <= 0) {
    return null
  }
  return Math.min(100, Math.max(0, (sprint.workdaysLeft / sprint.workdaysTotal) * 100))
}

export function SprintTile({
  sprint,
  burndown = null,
  burndownError = null,
}: {
  sprint: SprintInfo
  burndown?: BurndownPayload | null
  burndownError?: string | null
}) {
  const t = useText(TEXT)
  const widths = share(sprint.points)
  const left = timeLeftShare(sprint)
  const total = sprint.points.done + sprint.points.doing + sprint.points.open

  return (
    <section className="panel border-t-2 border-t-accent">
      <div className="panel-head">
        <IconSprint className="text-sm" />
        <span className="flex-1">{sprint.name}</span>
        <span className="num normal-case">{total} P</span>
        {burndown ? <BurndownGap payload={burndown} /> : null}
      </div>

      <div className="flex items-center gap-3">
        <div
          className="relative grid size-16 shrink-0 place-items-center rounded-full"
          style={{
            background:
              left == null
                ? 'var(--rule)'
                : `conic-gradient(var(--accent) ${left}%, var(--rule) 0)`,
          }}
          role="img"
          aria-label={
            left == null ? t.unknown : t.daysLeft(sprint.workdaysLeft, sprint.workdaysTotal)
          }
        >
          <span className="absolute inset-[7px] rounded-full bg-surface" />
          <span className="relative text-center leading-none">
            <span className="num block text-[20px] font-bold tracking-tight">
              {sprint.workdaysLeft ?? '—'}
            </span>
            <span className="block text-[8px] tracking-wide text-muted uppercase">{t.days}</span>
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex h-2 gap-0.5" role="img" aria-label={t.byState}>
            {SEGMENTS.map((segment, index) => (
              <div
                key={segment.key}
                style={{
                  background: segment.color,
                  width: `${widths[segment.key]}%`,
                  borderRadius:
                    index === 0 ? '4px 0 0 4px' : index === SEGMENTS.length - 1 ? '0 4px 4px 0' : '0',
                }}
              />
            ))}
          </div>

          <dl className="grid gap-0.5 text-[11px]">
            {SEGMENTS.map((segment) => (
              <div key={segment.key} className="flex items-center gap-2 text-ink-2">
                <i className="size-2 shrink-0 rounded-[2px]" style={{ background: segment.color }} />
                <dt>{t.segment[segment.key]}</dt>
                <dd className="num ml-auto text-ink">{sprint.points[segment.key]} P</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {total === 0 ? (
        <p className="mt-2 border-t border-rule pt-1.5 text-[11px] text-serious">
          {t.noPoints}
          {sprint.pointsField ? t.field(sprint.pointsField) : t.noField}
        </p>
      ) : null}

      {burndown || burndownError ? (
        <div className="mt-2 border-t border-rule pt-1.5">
          {burndownError ? (
            <p className="text-[11px] text-serious">Burndown: {burndownError}</p>
          ) : (
            <BurndownChart payload={burndown!} />
          )}
        </div>
      ) : null}
    </section>
  )
}
