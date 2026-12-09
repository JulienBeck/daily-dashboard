import type { Season } from '../../shared/season.js'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import type { EpicRow } from '../../shared/types.js'
import { dateFormat, useLang, useLocale, useText } from '../i18n.js'
import { IconGear, IconWarning } from '../icons.js'
import { SEASON_NAMES } from '../seasonNames.js'
import { Epics } from './Epics.js'
import { InboxButton } from './Inbox.js'
import { LangSwitch } from './LangSwitch.js'
import { SoundSwitch } from './SoundSwitch.js'
import { ProfileButton } from './Profile.js'

interface Props {
  season: Season
  next: Season
  nextStart: Date
  daysLeft: number
  reminder: boolean
  onDismiss: () => void
  preview: boolean
  clock: Date
  themeName: string | null
  onSaveThemeName?: (name: string | null) => Promise<void>
  epics: EpicRow[]
  epicsJql: string | null
  epicsError: string | null
  profile: ProfilePayload | null
  profileError: string | null
  onOpenProfile: () => void
  inboxCount: number
  inboxError: string | null
  onOpenInbox: () => void
  onOpenEpic?: (key: string) => void
  onOpenSettings?: () => void
}

const DATE = { weekday: 'long', day: 'numeric', month: 'long' } as const
const TIME = { hour: '2-digit', minute: '2-digit' } as const
const SHORT_DATE = { day: 'numeric', month: 'long' } as const

const TEXT = {
  de: {
    preview: (season: string) => `Vorschau: ${season}`,
    nextTheme: (season: string) => `nächstes Theme: ${season}`,
    plan: (season: string) => `Nächstes Theme planen: ${season} – klicken blendet die Warnung heute aus`,
    planLabel: 'Nächstes Theme planen, heute ausblenden',
    left: (days: number) => `noch ${days} ${days === 1 ? 'Arbeitstag' : 'Arbeitstage'}`,
    from: (date: string) => `ab ${date}`,
    settings: 'Einstellungen',
  },
  en: {
    preview: (season: string) => `Preview: ${season}`,
    nextTheme: (season: string) => `next theme: ${season}`,
    plan: (season: string) => `Plan the next theme: ${season} – click to hide the warning for today`,
    planLabel: 'Plan the next theme, hide for today',
    left: (days: number) => `${days} ${days === 1 ? 'workday' : 'workdays'} left`,
    from: (date: string) => `from ${date}`,
    settings: 'Settings',
  },
}

export function SeasonHeader({
  season,
  next,
  nextStart,
  daysLeft,
  reminder,
  onDismiss,
  preview,
  clock,
  themeName,
  onSaveThemeName,
  epics,
  epicsJql,
  epicsError,
  profile,
  profileError,
  onOpenProfile,
  inboxCount,
  inboxError,
  onOpenInbox,
  onOpenEpic,
  onOpenSettings,
}: Props) {
  const t = useText(TEXT)
  const locale = useLocale()
  const names = SEASON_NAMES[useLang()]
  return (
    <header className="panel grid grid-cols-[auto_1fr_auto] items-center gap-5 border-l-[3px] border-l-accent py-2.5">
      <div className="border-r border-rule pr-5 text-center">
        <div className="num text-[28px] leading-none font-semibold tracking-tight">
          {dateFormat(locale, TIME).format(clock)}
        </div>
        <div className="mt-1 text-[11px] text-ink-2">{dateFormat(locale, DATE).format(clock)}</div>
        {preview ? (
          <div className="text-[10px] text-accent">{t.preview(names[season.key])}</div>
        ) : null}
        <div className="mt-1.5 border-t border-rule pt-1.5 text-[11px] leading-snug text-muted" title={t.nextTheme(names[next.key])}>
          <div className={`num flex items-center justify-center gap-1${reminder ? ' text-warning' : ''}`}>
            {reminder ? (
              <button
                type="button"
                onClick={onDismiss}
                title={t.plan(names[next.key])}
                aria-label={t.planLabel}
                className="rounded p-0.5 text-[14px] leading-none hover:bg-white/10"
              >
                <IconWarning />
              </button>
            ) : null}
            <span className={reminder ? 'font-semibold' : undefined}>
              {t.left(daysLeft)}
            </span>
          </div>
          <div>{t.from(dateFormat(locale, SHORT_DATE).format(nextStart))}</div>
        </div>
      </div>

      <Epics headline={themeName} onSaveHeadline={onSaveThemeName} rows={epics} jql={epicsJql} error={epicsError} onOpen={onOpenEpic} />

      <div className="grid gap-1.5">
        <div className="flex gap-2">
          <InboxButton count={inboxCount} error={inboxError} onOpen={onOpenInbox} />
          <ProfileButton profile={profile} error={profileError} onOpen={onOpenProfile} />
        </div>
        <div className="flex items-center justify-center gap-1">
          <LangSwitch />
          <SoundSwitch />
          {onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={t.settings}
              title={t.settings}
              className="rounded px-1 py-0.5 text-[13px] leading-none text-muted hover:bg-white/10 hover:text-ink"
            >
              <IconGear />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  )
}
