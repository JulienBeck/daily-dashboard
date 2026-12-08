import { useEffect, useRef } from 'react'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfileQuest } from '../../shared/questlog/types.js'
import type { InboxMessage, InboxPayload } from '../../shared/rewards.js'
import { dateFormat, useLocale, useText } from '../i18n.js'
import { CompletedQuests } from './CompletedQuests.js'
import { Purse } from './Purse.js'
import { Window } from './Window.js'

const DAY = { day: 'numeric', month: 'short' } as const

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

function Row({ message, onOpen }: { message: InboxMessage; onOpen: () => void }) {
  const t = useText(TEXT)
  const locale = useLocale()
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        data-unread={!message.read || undefined}
        className="parchment grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 rounded-md border border-white/10 border-l-[3px] px-3 py-1.5 text-left data-[unread]:border-l-accent"
      >
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-ink">{message.quest.title}</span>
          <span className="block text-[10px] text-muted">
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
  const tasks = inbox?.messages.filter((message) => message.kind === 'distribute' && !message.done) ?? []
  const rewards = inbox?.messages.filter((message) => message.kind === 'reward') ?? []

  useEffect(() => {
    if (seen.current || !inbox) return
    seen.current = true
    const unread = inbox.messages.filter((message) => !message.read).map((message) => message.id)
    if (unread.length > 0) onSeen(unread)
  }, [inbox, onSeen])

  return (
    <Window label={t.inbox} onClose={onClose} className="grid grid-rows-[auto_1fr] gap-4">
      <h2 className="m-0 text-[22px] font-semibold">{t.inbox}</h2>
      {error ? (
        <p className="m-0 text-[12px] text-serious">{t.failed(error)}</p>
      ) : !inbox ? (
        <p className="m-0 text-[12px] text-muted">{t.loading}</p>
      ) : (
        <div className="scroller grid min-h-0 content-start gap-4 pr-1">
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
                {rewards.map((message) => (
                  <Row key={message.id} message={message} onOpen={() => onOpenReward(message.quest.key)} />
                ))}
              </ul>
            )}
          </section>
          <CompletedQuests quests={completed} />
        </div>
      )}
    </Window>
  )
}
