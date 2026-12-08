import { formatNumber } from '../../shared/questlog/quest.js'
import type { Difficulty, ProfileQuest } from '../../shared/questlog/types.js'
import { dateFormat, useLocale, useText } from '../i18n.js'
import { Purse } from './Purse.js'

const DIFFICULTY: Record<Difficulty, string> = {
  trivial: '#6b5a45',
  easy: '#2f6b1f',
  standard: '#8a6a00',
  difficult: '#a3520f',
  deadly: '#9e1b1b',
}

const DAY = { day: 'numeric', month: 'short', year: 'numeric' } as const

const TEXT = {
  de: { recent: 'Zuletzt erledigt', loading: 'Profil wird geladen …', none: 'Noch keine Quest abgeschlossen.' },
  en: { recent: 'Recently completed', loading: 'Loading profile …', none: 'No quest completed yet.' },
}

export function CompletedQuests({ quests }: { quests: ProfileQuest[] | null }) {
  const t = useText(TEXT)
  const locale = useLocale()
  return (
    <section aria-label={t.recent}>
      <div className="panel-head">{t.recent}</div>
      {!quests ? (
        <p className="m-0 text-[12px] text-muted">{t.loading}</p>
      ) : quests.length === 0 ? (
        <p className="m-0 text-[12px] text-muted">{t.none}</p>
      ) : (
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {quests.map((quest) => (
            <li key={quest.key}>
              <a
                href={quest.webUrl}
                target="_blank"
                rel="noreferrer"
                className="parchment grid grid-cols-[1fr_auto] items-center gap-x-4 rounded-md border border-white/10 border-l-[3px] px-3 py-1.5 no-underline"
                style={{ borderLeftColor: DIFFICULTY[quest.difficulty] }}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] text-ink">{quest.title}</span>
                  <span className="block text-[10px] text-muted">
                    {quest.key}
                    {quest.resolved ? ` · ${dateFormat(locale, DAY).format(new Date(quest.resolved))}` : ''}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5 text-[11px] text-ink-2">
                  <span className="num">
                    {quest.share < 1 ? <span className="mr-1.5 text-muted">{Math.round(quest.share * 100)} %</span> : null}
                    {formatNumber(quest.experience, locale)} XP
                  </span>
                  <Purse coins={quest.coins} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
