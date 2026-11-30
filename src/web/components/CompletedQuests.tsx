import { formatNumber } from '../../shared/questlog/quest.js'
import type { Difficulty, ProfileQuest } from '../../shared/questlog/types.js'
import { Purse } from './Profile.js'

const DIFFICULTY: Record<Difficulty, string> = {
  trivial: '#6b5a45',
  easy: '#2f6b1f',
  standard: '#8a6a00',
  difficult: '#a3520f',
  deadly: '#9e1b1b',
}

const day = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })

export function CompletedQuests({ quests }: { quests: ProfileQuest[] | null }) {
  return (
    <section aria-label="Zuletzt erledigt">
      <div className="panel-head">Zuletzt erledigt</div>
      {!quests ? (
        <p className="m-0 text-[12px] text-muted">Profil wird geladen …</p>
      ) : quests.length === 0 ? (
        <p className="m-0 text-[12px] text-muted">Noch keine Quest abgeschlossen.</p>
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
                    {quest.resolved ? ` · ${day.format(new Date(quest.resolved))}` : ''}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5 text-[11px] text-ink-2">
                  <span className="num">
                    {quest.share < 1 ? <span className="mr-1.5 text-muted">{Math.round(quest.share * 100)} %</span> : null}
                    {formatNumber(quest.experience)} XP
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
