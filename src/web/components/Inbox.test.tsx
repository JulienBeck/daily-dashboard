import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { InboxMessage, InboxPayload } from '../../shared/rewards.js'
import { InboxButton, InboxWindow, openCount, PAGE_SIZE } from './Inbox.js'
import { inLang } from '../inLang.js'

const task = (over: Partial<InboxMessage> = {}): InboxMessage => ({
  id: 1,
  kind: 'distribute',
  createdAt: '2026-11-12T09:00:00.000Z',
  read: false,
  done: false,
  quest: { key: 'PRO-1', title: 'Export als PDF bricht ab', dueAt: '2026-11-20T17:00:00.000Z' },
  ...over,
} as InboxMessage)

const reward = (over: Record<string, unknown> = {}): InboxMessage =>
  ({
    id: 2,
    kind: 'reward',
    createdAt: '2026-11-12T09:00:00.000Z',
    read: false,
    done: false,
    quest: { key: 'PRO-2', title: 'Caching im Proxy', dueAt: '2026-11-20T17:00:00.000Z' },
    coins: { gold: 0, silver: 70, copper: 50 },
    by: 'Ben Cohn',
    ...over,
  }) as InboxMessage

const payload = (messages: InboxMessage[]): InboxPayload => ({ me: { id: 'u0', name: 'Anna Berg' }, messages })

const open = (inbox: InboxPayload | null, error: string | null = null) => {
  const handlers = { onClose: vi.fn(), onOpenReward: vi.fn(), onSeen: vi.fn() }
  const view = render(<InboxWindow inbox={inbox} error={error} {...handlers} />)
  return { ...handlers, ...view }
}

describe('openCount', () => {
  it('counts open tasks, read or not, and unread rewards', () => {
    expect(
      openCount([
        task({ id: 1, read: true }),
        task({ id: 2, read: true, done: true }),
        reward({ id: 3 }),
        reward({ id: 4, read: true }),
      ]),
    ).toBe(2)
  })
})

describe('InboxButton', () => {
  it('shows how much is new and opens the inbox', () => {
    const onOpen = vi.fn()
    render(<InboxButton count={3} error={null} onOpen={onOpen} />)

    const button = screen.getByRole('button', { name: 'Posteingang, 3 neu' })
    expect(button).toHaveTextContent('3')

    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('shows no badge when nothing is new and says why the inbox is missing', () => {
    render(<InboxButton count={0} error="DATABASE_URL ist nicht gesetzt" onOpen={() => undefined} />)

    const button = screen.getByRole('button', { name: 'Posteingang' })
    expect(button).toHaveTextContent('')
    expect(button).toHaveAttribute('title', 'Posteingang: DATABASE_URL ist nicht gesetzt')
  })
})

describe('InboxWindow', () => {
  it('lists the rewards to distribute and opens one', () => {
    const { onOpenReward } = open(payload([task(), task({ id: 3, done: true, quest: { key: 'PRO-3', title: 'Erledigt', dueAt: '2026-11-20T17:00:00.000Z' } })]))

    const tasks = screen.getByRole('region', { name: 'Zu verteilen' })
    expect(within(tasks).getAllByRole('listitem')).toHaveLength(1)
    const row = within(tasks).getByRole('button', { name: /Export als PDF/ })
    expect(row).toHaveTextContent('PRO-1 · verteilt sich am 20. Nov. von selbst')

    fireEvent.click(row)
    expect(onOpenReward).toHaveBeenCalledWith('PRO-1')
  })

  it('lists the rewards received, with who distributed them', () => {
    open(payload([reward(), reward({ id: 4, by: null, quest: { key: 'PRO-4', title: 'Index', dueAt: '2026-11-20T17:00:00.000Z' } })]))

    const received = screen.getByRole('region', { name: 'Erhalten' })
    expect(within(received).getByRole('button', { name: /Caching/ })).toHaveTextContent('PRO-2 · verteilt von Ben Cohn')
    expect(within(received).getByRole('button', { name: /Caching/ })).toHaveTextContent('7050')
    expect(within(received).getByRole('button', { name: /Caching/ })).not.toHaveTextContent('XP')
    expect(within(received).getByRole('button', { name: /Index/ })).toHaveTextContent('automatisch verteilt')
  })

  it('marks what is unread and reports it as seen once', () => {
    const { onSeen, rerender } = open(payload([task(), reward({ read: true }), reward({ id: 5 })]))

    expect(screen.getByRole('button', { name: /Export als PDF/ })).toHaveAttribute('data-unread', 'true')
    expect(onSeen).toHaveBeenCalledWith([1, 5])

    rerender(<InboxWindow inbox={payload([task()])} error={null} onClose={() => undefined} onOpenReward={() => undefined} onSeen={onSeen} />)
    expect(onSeen).toHaveBeenCalledOnce()
  })

  it('lays every message on the parchment with a letter in its slot, sealed until read', () => {
    open(payload([task(), reward({ read: true })]))

    const unread = screen.getByRole('button', { name: /Export als PDF/ })
    const read = screen.getByRole('button', { name: /Caching/ })
    expect(unread.closest('[data-sheet]')).toHaveClass('parchment')
    expect(read.closest('[data-sheet]')).toHaveClass('parchment')
    expect(unread).not.toHaveClass('parchment')
    expect(unread.querySelector('[data-letter]')).toHaveAttribute('data-letter', 'sealed')
    expect(read.querySelector('[data-letter]')).toHaveAttribute('data-letter', 'open')
  })

  it('pages through the rewards received with the arrows below, tasks staying on top', () => {
    const many = Array.from({ length: PAGE_SIZE * 2 + 1 }, (_, index) =>
      reward({ id: 10 + index, read: true, quest: { key: `PRO-${10 + index}`, title: `Belohnung ${index + 1}`, dueAt: '2026-11-20T17:00:00.000Z' } }),
    )
    open(payload([task(), ...many]))
    const received = screen.getByRole('region', { name: 'Erhalten' })
    const previous = screen.getByRole('button', { name: 'Zurück' })
    const next = screen.getByRole('button', { name: 'Weiter' })

    expect(within(received).getAllByRole('listitem')).toHaveLength(PAGE_SIZE)
    expect(screen.getByText('Seite 1 von 3')).toBeInTheDocument()
    expect(previous).toBeDisabled()

    fireEvent.click(next)
    expect(within(received).getByRole('button', { name: new RegExp(`Belohnung ${PAGE_SIZE + 1}\\b`) })).toBeInTheDocument()
    expect(within(received).queryByRole('button', { name: /Belohnung 1\b/ })).not.toBeInTheDocument()

    fireEvent.click(next)
    expect(within(received).getAllByRole('listitem')).toHaveLength(1)
    expect(next).toBeDisabled()
    expect(screen.getByRole('button', { name: /Export als PDF/ })).toBeInTheDocument()

    fireEvent.click(previous)
    expect(screen.getByText('Seite 2 von 3')).toBeInTheDocument()
  })

  it('falls back to the last page left when the list shrinks under it', () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => reward({ id: 10 + index, read: true }))
    const { rerender } = open(payload(many(PAGE_SIZE * 2 + 1)))
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))

    rerender(<InboxWindow inbox={payload(many(PAGE_SIZE + 2))} error={null} onClose={() => undefined} onOpenReward={() => undefined} onSeen={() => undefined} />)
    expect(screen.getByText('Seite 2 von 2')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Erhalten' })).getAllByRole('listitem')).toHaveLength(2)
  })

  it('keeps the arrows below but greys them out while everything fits on one page', () => {
    open(payload(Array.from({ length: PAGE_SIZE }, (_, index) => reward({ id: 10 + index }))))

    expect(screen.getByRole('navigation', { name: 'Blättern' })).toHaveTextContent('Seite 1 von 1')
    expect(screen.getByRole('button', { name: 'Zurück' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeDisabled()
  })

  it('opens as large as the questlog', () => {
    open(payload([]))

    expect(screen.getByRole('dialog', { name: 'Posteingang' })).toHaveClass('book-window')
  })

  it('wears the questlog medallion with a stack of letters in the top-left corner', () => {
    open(payload([]))

    const medallion = document.querySelector('.medallion')
    expect(medallion).toHaveAttribute('aria-hidden', 'true')
    expect((medallion as HTMLElement).style.getPropertyValue('--medallion-art')).toMatch(/^url\(.*letters\.jpg/)
  })

  it('reports nothing as seen when everything was read', () => {
    const { onSeen } = open(payload([reward({ read: true })]))

    expect(onSeen).not.toHaveBeenCalled()
  })

  it('has a word for an empty inbox', () => {
    open(payload([]))

    expect(screen.getByText('Keine Belohnung wartet auf dich.')).toBeInTheDocument()
    expect(screen.getByText('Noch keine Belohnung erhalten.')).toBeInTheDocument()
  })

  it('says it is loading', () => {
    open(null)
    expect(screen.getByText('Posteingang wird geladen …')).toBeInTheDocument()
  })

  it('shows the error instead of the list', () => {
    open(null, 'Jira 401')
    expect(screen.getByText('Posteingang: Jira 401')).toBeInTheDocument()
  })

  it('closes with its corner button', () => {
    const { onClose } = open(payload([]))

    fireEvent.click(screen.getByRole('button', { name: 'Posteingang schließen' }))

    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('InboxWindow with the finished quests', () => {
  const finished = {
    key: 'PRO-3990',
    title: 'Suche liefert bei Umlauten keine Treffer',
    difficulty: 'deadly' as const,
    coins: { gold: 0, silver: 94, copper: 0 },
    share: 1,
    resolved: '2026-11-17T10:00:00.000+0100',
    webUrl: 'https://jira.test/browse/PRO-3990',
  }

  it('keeps the recently finished quests on a tab of their own', () => {
    render(
      <InboxWindow inbox={payload([reward()])} error={null} onClose={vi.fn()} onOpenReward={vi.fn()} onSeen={vi.fn()} completed={[finished]} />,
    )
    expect(screen.queryByRole('region', { name: 'Zuletzt erledigt' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Posteingang' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByRole('tab', { name: 'Zuletzt erledigt' }))

    const section = screen.getByRole('region', { name: 'Zuletzt erledigt' })
    expect(within(section).getByRole('link', { name: /Suche liefert bei Umlauten/ })).toHaveAttribute(
      'href',
      'https://jira.test/browse/PRO-3990',
    )
    expect(screen.queryByRole('region', { name: 'Erhalten' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Zuletzt erledigt' })).toHaveAttribute('aria-selected', 'true')
  })

  it('pages the finished quests on their own, apart from the inbox', () => {
    const quests = Array.from({ length: PAGE_SIZE + 2 }, (_, index) => ({ ...finished, key: `PRO-${4000 + index}`, title: `Erledigt ${index + 1}` }))
    const many = Array.from({ length: PAGE_SIZE * 2 + 1 }, (_, index) => reward({ id: 10 + index, read: true }))
    render(<InboxWindow inbox={payload(many)} error={null} onClose={vi.fn()} onOpenReward={vi.fn()} onSeen={vi.fn()} completed={quests} />)

    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(screen.getByText('Seite 2 von 3')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Zuletzt erledigt' }))
    expect(screen.getByText('Seite 1 von 2')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Zuletzt erledigt' })).getAllByRole('link')).toHaveLength(PAGE_SIZE)

    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    const links = within(screen.getByRole('region', { name: 'Zuletzt erledigt' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([expect.stringContaining(`Erledigt ${PAGE_SIZE + 1}`), expect.stringContaining(`Erledigt ${PAGE_SIZE + 2}`)])
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeDisabled()

    fireEvent.click(screen.getByRole('tab', { name: 'Posteingang' }))
    expect(screen.getByText('Seite 2 von 3')).toBeInTheDocument()
  })

  it('says the quests are still loading when the profile has not arrived', () => {
    open(payload([]))
    fireEvent.click(screen.getByRole('tab', { name: 'Zuletzt erledigt' }))

    expect(within(screen.getByRole('region', { name: 'Zuletzt erledigt' })).getByText('Profil wird geladen …')).toBeInTheDocument()
  })
})

describe('Inbox in English', () => {
  it('names the inbox, its sections and how a reward was handed out', () => {
    render(inLang('en', <InboxButton count={2} error={null} onOpen={vi.fn()} />))
    expect(screen.getByRole('button', { name: 'Inbox, 2 new' })).toBeInTheDocument()

    render(
      inLang(
        'en',
        <InboxWindow inbox={payload([task(), reward()])} error={null} onClose={vi.fn()} onOpenReward={vi.fn()} onSeen={vi.fn()} />,
      ),
    )

    const pending = screen.getByRole('region', { name: 'To hand out' })
    expect(pending).toHaveTextContent('PRO-1 · hands itself out on 20 Nov')
    expect(pending).toHaveTextContent('Hand out')
    expect(screen.getByRole('region', { name: 'Received' })).toHaveTextContent('PRO-2 · handed out by Ben Cohn')
    expect(screen.getByRole('heading', { name: 'Inbox' })).toBeInTheDocument()
  })

  it('says so when nothing is waiting', () => {
    render(inLang('en', <InboxWindow inbox={payload([])} error={null} onClose={vi.fn()} onOpenReward={vi.fn()} onSeen={vi.fn()} />))

    expect(screen.getByText('No reward is waiting for you.')).toBeInTheDocument()
    expect(screen.getByText('No reward received yet.')).toBeInTheDocument()
  })
})
