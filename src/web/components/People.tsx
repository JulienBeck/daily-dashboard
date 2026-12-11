import { useState, type ReactNode } from 'react'
import type {
  CalendarByMember,
  CalendarEntry,
  CommitRow,
  TeamMember,
  UpcomingAbsence,
} from '../../shared/types.js'
import { dateFormat, type Lang, LOCALE, useLang } from '../i18n.js'
import { IconChevron, IconMerge, IconPeople, IconStale, IconTimer } from '../icons.js'

interface Props {
  team: TeamMember[]
  commits: Record<string, CommitRow[]>
  commitProblems?: Record<string, string>
  calendar: CalendarByMember
  commitsError?: string | null
  calendarError?: string | null
}

const TIME = { hour: '2-digit', minute: '2-digit' } as const
const WEEKDAY = { weekday: 'short' } as const
const DATE = { day: '2-digit', month: '2-digit' } as const

const TEXT = {
  de: {
    tomorrow: (label: string) => `${label} ab morgen`,
    from: (label: string, when: string) => `${label} ab ${when}`,
    allDay: 'ganztägig',
    yesterday: (when: string) => `gestern ${when}`,
    calendar: 'Kalender',
    span: (from: string, to: string) => `${from} bis ${to}`,
    commits: (count: number, title: string) => `${count} Commits, zuletzt „${title}"`,
  },
  en: {
    tomorrow: (label: string) => `${label} from tomorrow`,
    from: (label: string, when: string) => `${label} from ${when}`,
    allDay: 'all day',
    yesterday: (when: string) => `yesterday ${when}`,
    calendar: 'Calendar',
    span: (from: string, to: string) => `${from} to ${to}`,
    commits: (count: number, title: string) => `${count} commits, latest "${title}"`,
  },
}

export function awayOf(member: TeamMember, calendar: CalendarByMember): string | null {
  return calendar[member.name]?.away ?? member.away
}

export function nextAwayOf(next: UpcomingAbsence | null, lang: Lang = 'de'): string | null {
  if (!next) return null
  const t = TEXT[lang]
  const day = new Date(`${next.from}T00:00:00`)
  if (next.inDays === 1) return t.tomorrow(next.label)
  if (next.inDays <= 6) return t.from(next.label, dateFormat(LOCALE[lang], WEEKDAY).format(day))
  return t.from(next.label, dateFormat(LOCALE[lang], DATE).format(day))
}

export function isOver(entry: CalendarEntry, now: Date): boolean {
  return new Date(entry.end).getTime() <= now.getTime()
}

export function leadOf(entry: CalendarEntry, yesterday: boolean, lang: Lang = 'de'): string {
  const t = TEXT[lang]
  const when = entry.allDay ? t.allDay : dateFormat(LOCALE[lang], TIME).format(new Date(entry.start))
  return yesterday ? t.yesterday(when) : when
}

function Line({
  icon,
  lead,
  text,
  trail,
  dim,
  title,
}: {
  icon: ReactNode
  lead: string
  text: string
  trail?: string
  dim: boolean
  title: string
}) {
  return (
    <li
      className={`flex items-baseline gap-1.5 text-[11px] ${dim ? 'text-muted' : 'text-ink-2'}`}
      title={title}
    >
      <span className="shrink-0 translate-y-0.5 text-muted">{icon}</span>
      <span className="num shrink-0 text-muted">{lead}</span>
      <span className={`truncate ${dim ? '' : 'text-ink'}`}>{text}</span>
      {trail ? <span className="num ml-auto shrink-0">{trail}</span> : null}
    </li>
  )
}

export function People({
  team,
  commits,
  commitProblems = {},
  calendar,
  commitsError,
  calendarError,
}: Props) {
  const lang = useLang()
  const t = TEXT[lang]
  const present = team.filter((member) => awayOf(member, calendar) === null).length
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('people-open') ?? '{}') as Record<string, boolean>
    } catch {
      return {}
    }
  })

  const toggle = (name: string) =>
    setOpen((previous) => {
      const next = { ...previous, [name]: !(previous[name] ?? true) }
      localStorage.setItem('people-open', JSON.stringify(next))
      return next
    })

  const broken = [
    commitsError ? `Commits: ${commitsError}` : null,
    calendarError ? `${t.calendar}: ${calendarError}` : null,
  ].filter((message): message is string => message !== null)

  return (
    <section className="panel grid min-h-0 grid-rows-[auto_1fr]">
      <div>
        <div className={broken.length > 0 ? 'panel-head mb-2' : 'panel-head'}>
          <IconPeople className="text-sm" />
          <span className="flex-1">Team</span>
          <span className="num normal-case">
            {present} / {team.length}
          </span>
        </div>

        {/* Without this the panel just stays empty and looks like a quiet day. */}
        {broken.map((message) => (
          <p key={message} className="flex items-center gap-1.5 pb-2 text-[11px] text-serious">
            <IconStale className="shrink-0 text-xs" />
            <span className="truncate" title={message}>
              {message}
            </span>
          </p>
        ))}
      </div>

      <ul className="scroller grid min-h-0 content-start gap-3 text-[13px]" role="list">
        {team.map((member) => {
          const away = awayOf(member, calendar)
          const soon = away ? null : nextAwayOf(member.nextAway, lang)
          const pushes = commits[member.name] ?? []
          const problem = commitProblems[member.name]
          const day = calendar[member.name]
          const agenda = [
            ...(day?.yesterday ?? []).map((entry) => ({ entry, yesterday: true })),
            ...(day?.today ?? []).map((entry) => ({ entry, yesterday: false })),
          ]

          const count = pushes.length + agenda.length
          // Open unless this member was folded away by hand: the commit tree is
          // what the panel is for, and a 10px badge is not a visible fallback.
          const expanded = open[member.name] ?? true

          return (
            <li key={member.name}>
              <button
                type="button"
                onClick={() => toggle(member.name)}
                disabled={count === 0}
                aria-expanded={count === 0 ? undefined : expanded}
                className={`flex w-full items-center gap-2.5 text-left ${
                  away ? 'text-muted' : 'text-ink-2'
                } ${count > 0 ? 'hover:text-ink' : 'cursor-gauntlet'}`}
              >
                {member.avatar ? (
                  <img
                    src={member.avatar}
                    alt={member.name}
                    className={`size-6 shrink-0 rounded-full border border-white/10 ${
                      away ? 'opacity-45' : ''
                    }`}
                    width={24}
                    height={24}
                  />
                ) : (
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full border border-white/10 bg-card text-[10px] font-bold ${
                      away ? 'opacity-45' : ''
                    }`}
                  >
                    {member.initials}
                  </span>
                )}
                {member.name}
                {count > 0 ? (
                  <>
                    <IconChevron
                      className={`shrink-0 text-[11px] text-muted transition-transform ${
                        expanded ? 'rotate-90' : ''
                      }`}
                    />
                    <span className="num rounded-full bg-card px-1.5 text-[10px] text-muted">
                      {count}
                    </span>
                  </>
                ) : null}
                {away ? <span className="ml-auto text-[11px]">{away}</span> : null}
                {soon ? (
                  <span
                    className="ml-auto shrink-0 text-[11px] text-muted"
                    title={t.span(member.nextAway!.from, member.nextAway!.to)}
                  >
                    {soon}
                  </span>
                ) : null}
              </button>

              {problem ? (
                <p className="mt-1 ml-[34px] flex items-baseline gap-1.5 text-[11px] text-serious">
                  <IconStale className="shrink-0 translate-y-0.5 text-[11px]" />
                  <span className="truncate" title={problem}>
                    {problem}
                  </span>
                </p>
              ) : null}

              {expanded && count > 0 ? (
                <ul className="mt-1 ml-[34px] grid gap-0.5 border-l border-rule pl-2.5" role="list">
                  {pushes.map((commit) => (
                    <Line
                      key={`c-${commit.project}-${commit.at}`}
                      icon={<IconMerge className="text-[11px]" />}
                      lead={commit.project}
                      text={commit.title}
                      trail={commit.count > 1 ? `×${commit.count}` : undefined}
                      dim={false}
                      title={`${commit.project}${commit.ref ? ` · ${commit.ref}` : ''} · ${t.commits(commit.count, commit.title)}`}
                    />
                  ))}
                  {agenda.map(({ entry, yesterday }) => (
                    <Line
                      key={`e-${entry.start}-${entry.summary}`}
                      icon={<IconTimer className="text-[11px]" />}
                      lead={leadOf(entry, yesterday, lang)}
                      text={entry.summary}
                      dim={yesterday || isOver(entry, new Date())}
                      title={entry.summary}
                    />
                  ))}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
