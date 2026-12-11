import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfileQuest } from '../../shared/questlog/types.js'
import type { InboxMessage, InboxPayload } from '../../shared/rewards.js'
import lettersUrl from '../assets/inbox/letters.jpg'
import { dateFormat, useLocale, useText } from '../i18n.js'
import { CompletedQuests } from './CompletedQuests.js'
import { Purse } from './Purse.js'
import { Window } from './Window.js'

const DAY = { day: 'numeric', month: 'short' } as const

export const PAGE_SIZE = 10

const TEXT = {
  de: {
    inbox: 'Posteingang',
    inboxNew: (count: number) => `Posteingang, ${count} neu`,
    failed: (error: string) => `Posteingang: ${error}`,
    loading: 'Posteingang wird geladen …',
    distributesItself: (day: string) => ` · verteilt sich am ${day} von selbst`,
    distributedBy: (name: string) => ` · verteilt von ${name}`,
    distributedAutomatically: ' · automatisch verteilt',
    distribute: 'Verteilen',
    toDistribute: 'Zu verteilen',
    nothingWaiting: 'Keine Belohnung wartet auf dich.',
    received: 'Erhalten',
    nothingReceived: 'Noch keine Belohnung erhalten.',
    previous: 'Zurück',
    next: 'Weiter',
    paging: 'Blättern',
    recent: 'Zuletzt erledigt',
    page: (at: number, of: number) => `Seite ${at} von ${of}`,
  },
  en: {
    inbox: 'Inbox',
    inboxNew: (count: number) => `Inbox, ${count} new`,
    failed: (error: string) => `Inbox: ${error}`,
    loading: 'Loading inbox …',
    distributesItself: (day: string) => ` · hands itself out on ${day}`,
    distributedBy: (name: string) => ` · handed out by ${name}`,
    distributedAutomatically: ' · handed out automatically',
    distribute: 'Hand out',
    toDistribute: 'To hand out',
    nothingWaiting: 'No reward is waiting for you.',
    received: 'Received',
    nothingReceived: 'No reward received yet.',
    previous: 'Prev',
    next: 'Next',
    paging: 'Pages',
    recent: 'Recently completed',
    page: (at: number, of: number) => `Page ${at} of ${of}`,
  },
}

export const openCount = (messages: readonly InboxMessage[]) =>
  messages.filter((message) => (message.kind === 'distribute' && !message.done) || !message.read).length

function Envelope() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="3" y="5.5" width="18" height="13" rx="1.5" fill="#e0cb9c" stroke="#6d5222" strokeWidth="1.2" />
      <path d="M3.6 6.4 12 13l8.4-6.6" fill="none" stroke="#6d5222" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="12" cy="13.6" r="2.2" fill="#9e1b1b" />
    </svg>
  )
}

export function InboxButton({
  count,
  error,
  onOpen,
}: {
  count: number
  error: string | null
  onOpen: () => void
}) {
  const t = useText(TEXT)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={count > 0 ? t.inboxNew(count) : t.inbox}
      title={error ? t.failed(error) : t.inbox}
      className="metal-button relative size-12 shrink-0"
    >
      <Envelope />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="num absolute -top-2 -right-2 grid h-[18px] min-w-[18px] place-items-center rounded-full border border-black/60 bg-critical px-1 text-[10px] leading-none font-bold text-white"
        >
          {count}
        </span>
      ) : null}
    </button>
  )
}

const PAPER = '#efe0bb'
const INK = '#6d5222'

function Letter({ sealed }: { sealed: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" data-letter={sealed ? 'sealed' : 'open'}>
      {sealed ? (
        <>
          <rect x="3.5" y="8" width="25" height="17" rx="1" fill={PAPER} stroke={INK} strokeWidth="1.1" />
          <path d="M4 24.5 13 16.6M28 24.5 19 16.6" fill="none" stroke={INK} strokeWidth="0.7" opacity="0.6" />
          <path d="M4 8.5 16 18 28 8.5" fill="none" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="16" cy="18" r="3.6" fill="#9e1b1b" stroke="#560b0b" strokeWidth="0.8" />
          <circle cx="16" cy="18" r="1.6" fill="none" stroke="#d9605a" strokeWidth="0.6" />
        </>
      ) : (
        <>
          <path d="M3.5 9 16 2 28.5 9Z" fill="#e2cc98" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
          <rect x="7" y="4.5" width="18" height="13" fill="#fbf4de" stroke={INK} strokeWidth="0.7" />
          <path d="M9.5 8h13M9.5 10.5h13M9.5 13h9" stroke={INK} strokeWidth="0.7" opacity="0.55" />
          <path d="M3.5 9 16 18 28.5 9V25H3.5Z" fill={PAPER} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <path d={back ? 'M8.5 1.5 3 6l5.5 4.5Z' : 'M3.5 1.5 9 6l-5.5 4.5Z'} fill="currentColor" stroke="#000" strokeWidth="0.6" />
    </svg>
  )
}

const SLOT =
  'grid size-10 place-items-center rounded-[3px] border border-black/70 bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.85)]'

function Row({ message, onOpen }: { message: InboxMessage; onOpen: () => void }) {
  const t = useText(TEXT)
  const locale = useLocale()
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        data-unread={!message.read || undefined}
        className="grid w-full cursor-gauntlet grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-[3px] border border-hairline bg-card py-1 pr-3 pl-1 text-left hover:bg-hairline data-[unread]:border-accent"
      >
        <span className={SLOT}>
          <Letter sealed={!message.read} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold text-ink">{message.quest.title}</span>
          <span className="block truncate text-[11px] text-muted">
            {message.quest.key}
            {message.kind === 'distribute'
              ? t.distributesItself(dateFormat(locale, DAY).format(new Date(message.quest.dueAt)))
              : message.by
                ? t.distributedBy(message.by)
                : t.distributedAutomatically}
          </span>
        </span>
        {message.kind === 'reward' ? (
          <span className="flex flex-col items-end gap-0.5 text-[11px] text-ink-2">
            <span className="num">+{formatNumber(message.experience, locale)} XP</span>
            <Purse coins={message.coins} />
          </span>
        ) : (
          <span className="text-[11px] font-semibold text-accent">{t.distribute}</span>
        )}
      </button>
    </li>
  )
}

function Pager({ current, pages, onPage }: { current: number; pages: number; onPage: (page: number) => void }) {
  const t = useText(TEXT)
  return (
    <nav aria-label={t.paging} className="flex items-center justify-between border-t border-rule pt-3 text-[12px] text-ink-2">
      <span className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={t.previous}
          disabled={current === 0}
          onClick={() => onPage(current - 1)}
          className="red-button size-7"
        >
          <Arrow back />
        </button>
        <span aria-hidden="true">{t.previous}</span>
      </span>
      <span className="num text-muted">{t.page(current + 1, pages)}</span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true">{t.next}</span>
        <button
          type="button"
          aria-label={t.next}
          disabled={current === pages - 1}
          onClick={() => onPage(current + 1)}
          className="red-button size-7"
        >
          <Arrow />
        </button>
      </span>
    </nav>
  )
}

type Tab = 'mail' | 'done'

const pageCount = (length: number) => Math.max(1, Math.ceil(length / PAGE_SIZE))
const pageOf = <T,>(list: readonly T[], page: number) => list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
const MEDALLION = { '--medallion-art': `url(${lettersUrl})` } as CSSProperties

export function InboxWindow({
  inbox,
  error,
  onClose,
  onOpenReward,
  onSeen,
  completed = null,
}: {
  inbox: InboxPayload | null
  error: string | null
  onClose: () => void
  onOpenReward: (key: string) => void
  onSeen: (ids: number[]) => void
  completed?: ProfileQuest[] | null
}) {
  const t = useText(TEXT)
  const seen = useRef(false)
  const [tab, setTab] = useState<Tab>('mail')
  const [pages, setPages] = useState<Record<Tab, number>>({ mail: 0, done: 0 })
  const tasks = inbox?.messages.filter((message) => message.kind === 'distribute' && !message.done) ?? []
  const rewards = inbox?.messages.filter((message) => message.kind === 'reward') ?? []
  const counts: Record<Tab, number> = { mail: pageCount(rewards.length), done: pageCount(completed?.length ?? 0) }
  const current = Math.min(pages[tab], counts[tab] - 1)

  useEffect(() => {
    if (seen.current || !inbox) return
    seen.current = true
    const unread = inbox.messages.filter((message) => !message.read).map((message) => message.id)
    if (unread.length > 0) onSeen(unread)
  }, [inbox, onSeen])

  const tabs: [Tab, string][] = [
    ['mail', t.inbox],
    ['done', t.recent],
  ]

  return (
    <Window label={t.inbox} onClose={onClose} book className="grid grid-rows-[auto_minmax(0,1fr)_auto] gap-4">
      <div className="medallion" aria-hidden="true" style={MEDALLION} />
      <div role="tablist" aria-label={t.inbox} className="side-tabs">
        {tabs.map(([key, name]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className="side-tab">
            {name}
          </button>
        ))}
      </div>
      <h2 className="m-0 pl-12 text-[22px] font-semibold">{t.inbox}</h2>
      {tab === 'done' ? (
        <div role="tabpanel" aria-label={t.recent} className="scroller grid min-h-0 content-start pr-1">
          <CompletedQuests quests={completed ? pageOf(completed, current) : null} />
        </div>
      ) : error ? (
        <p className="m-0 text-[12px] text-serious">{t.failed(error)}</p>
      ) : !inbox ? (
        <p className="m-0 text-[12px] text-muted">{t.loading}</p>
      ) : (
        <div role="tabpanel" aria-label={t.inbox} className="scroller grid min-h-0 content-start pr-1">
          <div
            data-sheet
            className="parchment grid gap-4 rounded-[4px] border border-black/60 p-3 shadow-[inset_0_0_14px_rgba(60,35,10,0.45)]"
          >
            <section aria-label={t.toDistribute}>
              <div className="panel-head">{t.toDistribute}</div>
              {tasks.length === 0 ? (
                <p className="m-0 text-[12px] text-muted">{t.nothingWaiting}</p>
              ) : (
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {tasks.map((message) => (
                    <Row key={message.id} message={message} onOpen={() => onOpenReward(message.quest.key)} />
                  ))}
                </ul>
              )}
            </section>
            <section aria-label={t.received}>
              <div className="panel-head">{t.received}</div>
              {rewards.length === 0 ? (
                <p className="m-0 text-[12px] text-muted">{t.nothingReceived}</p>
              ) : (
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {pageOf(rewards, current).map((message) => (
                    <Row key={message.id} message={message} onOpen={() => onOpenReward(message.quest.key)} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
      <Pager current={current} pages={counts[tab]} onPage={(page) => setPages((all) => ({ ...all, [tab]: page }))} />
    </Window>
  )
}
