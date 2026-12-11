import { useState } from 'react'
import type { IssueRow } from '../../shared/types.js'
import { useText } from '../i18n.js'
import { IconBoard, IconFlag } from '../icons.js'

type Lane = IssueRow['lane']

const LANES = [{ key: 'todo' as const }, { key: 'doing' as const }, { key: 'done' as const }]

const TEXT = {
  de: {
    lane: { todo: 'To Do', doing: 'In Arbeit', done: 'Erledigt' } as Record<Lane, string>,
    noWeek: 'ohne Woche',
    blocked: 'blockiert',
    unassigned: 'nicht zugewiesen',
    title: 'Stories im Sprint',
    moveFailed: 'Jira: Verschieben fehlgeschlagen',
    issues: (count: number) => `${count} ${count === 1 ? 'Vorgang' : 'Vorgänge'}`,
    expand: (band: string) => `${band} ausklappen`,
    switchTo: (band: string) => `Zu ${band} wechseln`,
    week: (number: string) => `Woche ${number}`,
  },
  en: {
    lane: { todo: 'To Do', doing: 'In Progress', done: 'Done' } as Record<Lane, string>,
    noWeek: 'no week',
    blocked: 'blocked',
    unassigned: 'unassigned',
    title: 'Sprint stories',
    moveFailed: 'Jira: move failed',
    issues: (count: number) => `${count} ${count === 1 ? 'issue' : 'issues'}`,
    expand: (band: string) => `Expand ${band}`,
    switchTo: (band: string) => `Switch to ${band}`,
    week: (number: string) => `Week ${number}`,
  },
}

export const REST = 'ohne Woche'

export interface Band {
  label: string
  issues: IssueRow[]
}

export interface Move {
  lane?: Lane
  week?: string | null
}

export type Moves = Record<string, Move>

export function applyMoves(issues: readonly IssueRow[], moves: Moves): IssueRow[] {
  return issues.map((issue) => {
    const move = moves[issue.key]
    if (!move) return issue
    const next = { ...issue, ...move }
    return next.lane === issue.lane && next.week === issue.week ? issue : next
  })
}

export function weekName(component: string, week: (number: string) => string): string {
  const numbered = /^(?:woche|week)\s*(\d+)$/i.exec(component.trim())
  return numbered ? week(numbered[1]!) : component
}

export function bandsOf(issues: readonly IssueRow[], weeks: readonly string[], keepEmpty = false): Band[] {
  const bands = weeks
    .map((label) => ({ label, issues: issues.filter((issue) => issue.week === label) }))
    .filter((band) => keepEmpty || band.issues.length > 0)
  const rest = issues.filter((issue) => issue.week === null)
  if (rest.length > 0) bands.push({ label: REST, issues: rest })
  return bands
}

const WEEK_WORKDAYS = 5

export function openBand(
  bands: readonly Band[],
  weeks: readonly string[],
  workdaysLeft: number | null,
): string | null {
  const wanted = workdaysLeft != null && workdaysLeft <= WEEK_WORKDAYS ? weeks[1] : weeks[0]
  const current = bands.find((candidate) => candidate.label === wanted)
  const filled = bands.find((candidate) => candidate.issues.length > 0)
  const band = current?.issues.length ? current : (filled ?? bands[0])
  return band?.label ?? null
}

function Card({
  issue,
  draggable,
  busy,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  issue: IssueRow
  draggable: boolean
  busy: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onOpen?: (key: string) => void
}) {
  const t = useText(TEXT)
  const done = issue.lane === 'done'
  const accent = done ? 'var(--ink-muted)' : issue.flagged ? 'var(--critical)' : 'var(--accent)'

  return (
    <a
      href={issue.webUrl}
      target="_blank"
      rel="noreferrer"
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', issue.key)
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={(event) => {
        if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        onOpen(issue.key)
      }}
      className={`parchment block rounded-lg border border-white/10 border-l-2 bg-card px-2.5 py-1.5 no-underline ${
        done ? 'opacity-55' : ''
      } ${draggable ? 'cursor-gauntlet-grab active:cursor-gauntlet-grabbing' : ''} ${busy ? 'animate-pulse' : ''}`}
      style={{ borderLeftColor: done ? 'var(--rule)' : accent }}
    >
      <div
        className="num flex items-center gap-1 text-[10px] font-bold tracking-wide"
        style={{ color: accent }}
      >
        {issue.key}
        {issue.flagged ? <IconFlag className="text-xs" title={t.blocked} /> : null}
      </div>
      <p className="my-1 text-[13px] leading-snug text-ink">{issue.summary}</p>
      <div className="flex items-center gap-2 text-[11px] text-muted">
        {issue.avatar ? (
          <img
            src={issue.avatar}
            alt={issue.assignee ?? t.unassigned}
            title={issue.assignee ?? t.unassigned}
            className="size-5 shrink-0 rounded-full border border-white/10"
            width={20}
            height={20}
          />
        ) : (
          <span
            className="grid size-5 place-items-center rounded-full border border-white/10 bg-surface text-[9px] font-bold text-ink-2"
            title={issue.assignee ?? t.unassigned}
          >
            {issue.initials}
          </span>
        )}
        {issue.points != null ? <span className="num ml-auto text-ink-2">{issue.points} P</span> : null}
      </div>
    </a>
  )
}

export function Stories({
  issues,
  weeks,
  workdaysLeft = null,
  onMove,
  onWeek,
  onOpen,
}: {
  issues: IssueRow[]
  weeks: string[]
  workdaysLeft?: number | null
  onMove?: (key: string, lane: Lane) => Promise<unknown>
  onWeek?: (key: string, week: string | null) => Promise<unknown>
  onOpen?: (key: string) => void
}) {
  const t = useText(TEXT)
  const [moves, setMoves] = useState<Moves>({})
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string>()

  const shown = applyMoves(issues, moves)
  const points = shown.reduce((total, issue) => total + (issue.points ?? 0), 0)
  const bands = bandsOf(shown, weeks, Boolean(dragging && onWeek))
  const lone = bands.length === 1 && bands[0]!.label === REST
  const nameOf = (label: string) => (label === REST ? t.noWeek : weekName(label, t.week))
  const open = bands.some((band) => band.label === picked) ? picked : openBand(bands, weeks, workdaysLeft)
  const after = (label: string) => bands[(bands.findIndex((band) => band.label === label) + 1) % bands.length]

  const forget = (key: string) =>
    setMoves((previous) => {
      const rest = { ...previous }
      delete rest[key]
      return rest
    })

  const run = (key: string, move: Move, call: Promise<unknown>) => {
    setError(null)
    setMoves((previous) => ({ ...previous, [key]: move }))
    void call.then(
      () => forget(key),
      (reason: unknown) => {
        forget(key)
        setError(reason instanceof Error ? reason.message : String(reason))
      },
    )
  }

  const drop = (lane: Lane, key: string) => {
    setOver(null)
    setDragging(null)
    const issue = shown.find((row) => row.key === key)
    if (!onMove || !issue || issue.lane === lane) return
    run(key, { lane }, onMove(key, lane))
  }

  const dropOnWeek = (week: string | null, key: string) => {
    setOver(null)
    setDragging(null)
    const issue = shown.find((row) => row.key === key)
    if (!onWeek || !issue || issue.week === week) return
    setPicked(open ?? undefined)
    run(key, { week }, onWeek(key, week))
  }

  return (
    <section className="panel grid min-h-0 grid-rows-[auto_auto_1fr] border-t-2 border-t-accent">
      <div className="panel-head">
        <IconBoard className="text-sm" />
        <span className="flex-1">{t.title}</span>
        {error ? (
          <span className="normal-case text-serious" title={error}>
            {t.moveFailed}
          </span>
        ) : null}
        <span className="num normal-case">
          {t.issues(shown.length)} · {points} P
        </span>
      </div>

      <div className="mb-2 grid grid-cols-3 gap-2.5">
        {LANES.map((lane) => (
          <h3
            key={lane.key}
            className="flex items-center gap-2 border-b border-rule pb-1.5 text-[11px] tracking-wider text-muted uppercase"
          >
            {t.lane[lane.key]}
            <span className="num ml-auto rounded-full bg-card px-1.5 text-[11px] text-ink-2">
              {shown.filter((issue) => issue.lane === lane.key).length}
            </span>
          </h3>
        ))}
      </div>

      <div
        className="grid min-h-0 gap-2.5 overflow-hidden"
        style={{
          gridTemplateRows: bands
            .map((band) => (band.label === open ? 'minmax(0, 1fr)' : 'auto'))
            .join(' '),
        }}
      >
        {bands.map((band) => {
          const expanded = band.label === open
          const week = band.label === REST ? null : band.label
          const headZone = `week:${band.label}`
          const name = nameOf(band.label)
          const next = after(band.label)
          const nextName = nameOf(next.label)
          return (
            <div
              key={band.label}
              className={`grid min-h-0 ${lone ? 'grid-rows-[1fr]' : expanded ? 'grid-rows-[auto_1fr]' : 'grid-rows-[auto]'}`}
            >
              {lone ? null : (
                <div
                  onDragOver={(event) => {
                    if (!onWeek || !dragging) return
                    event.preventDefault()
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
                    setOver(headZone)
                  }}
                  onDragLeave={() => setOver((current) => (current === headZone ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault()
                    const key = event.dataTransfer?.getData('text/plain') || dragging
                    if (key) dropOnWeek(week, key)
                  }}
                  className={`mb-1.5 flex items-center gap-2 rounded border border-dashed px-1 ${
                    over === headZone
                      ? 'border-accent bg-accent/5'
                      : dragging && onWeek
                        ? 'border-rule'
                        : 'border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    title={!expanded ? t.expand(name) : next === band ? undefined : t.switchTo(nextName)}
                    onClick={() => setPicked(expanded ? next.label : band.label)}
                    className={`rounded px-1.5 py-0.5 text-[10px] tracking-wider uppercase ${
                      expanded ? 'bg-accent/20 text-ink' : 'bg-card text-ink-2 hover:text-ink'
                    }`}
                  >
                    {name}
                  </button>
                  <span className="num text-[10px] text-muted">
                    {band.issues.reduce((total, issue) => total + (issue.points ?? 0), 0)} P
                  </span>
                  {expanded ? null : (
                    <span className="num text-[10px] text-muted">{t.issues(band.issues.length)}</span>
                  )}
                  <span className="h-px flex-1 bg-rule" />
                </div>
              )}
              {expanded ? (
                <div className="grid min-h-0 grid-cols-3 grid-rows-[minmax(0,1fr)] gap-2.5">
                  {LANES.map((lane) => {
                    const zone = `${band.label}:${lane.key}`
                    return (
                      <ul
                        key={lane.key}
                        role="list"
                        aria-label={`${t.lane[lane.key]} · ${name}`}
                        onDragOver={(event) => {
                          if (!onMove || !dragging) return
                          event.preventDefault()
                          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
                          setOver(zone)
                        }}
                        onDragLeave={() =>
                          setOver((current) => (current === zone ? null : current))
                        }
                        onDrop={(event) => {
                          event.preventDefault()
                          const key = event.dataTransfer?.getData('text/plain') || dragging
                          if (key) drop(lane.key, key)
                        }}
                        className={`scroller grid min-h-0 content-start gap-1.5 rounded-lg border border-dashed ${
                          over === zone
                            ? 'border-accent bg-accent/5'
                            : dragging
                              ? 'border-rule'
                              : 'border-transparent'
                        } ${onMove ? 'min-h-8' : ''}`}
                      >
                        {band.issues
                          .filter((issue) => issue.lane === lane.key)
                          .map((issue) => (
                            <li key={issue.key}>
                              <Card
                                issue={issue}
                                draggable={Boolean(onMove)}
                                busy={issue.key in moves}
                                onDragStart={() => setDragging(issue.key)}
                                onDragEnd={() => {
                                  setDragging(null)
                                  setOver(null)
                                }}
                                onOpen={onOpen}
                              />
                            </li>
                          ))}
                      </ul>
                    )
                  })}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
