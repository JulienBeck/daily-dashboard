import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { IssueRow } from '../../shared/types.js'
import { inLang } from '../inLang.js'
import { applyMoves, bandsOf, openBand, Stories, weekName } from './Stories.js'

const issue = (over: Partial<IssueRow> = {}): IssueRow => ({
  key: 'KI-1',
  summary: 'Etwas tun',
  assignee: 'J. Beck',
  initials: 'JB',
  avatar: null,
  points: 3,
  flagged: false,
  lane: 'todo',
  week: 'Woche 1',
  webUrl: 'https://jira.example.com/browse/KI-1',
  ...over,
})

const WEEKS = ['Woche 1', 'Woche 2']

describe('bandsOf', () => {
  it('keeps the configured week order, not the order of the issues', () => {
    const bands = bandsOf(
      [issue({ key: 'a', week: 'Woche 2' }), issue({ key: 'b', week: 'Woche 1' })],
      WEEKS,
    )
    expect(bands.map((band) => band.label)).toEqual(['Woche 1', 'Woche 2'])
  })

  it('hides a week nothing is planned into, like the band without a week', () => {
    expect(bandsOf([issue({ week: 'Woche 1' })], WEEKS).map((band) => band.label)).toEqual(['Woche 1'])
    expect(bandsOf([], WEEKS)).toEqual([])
  })

  it('keeps an empty week when asked to, so a dragged card can still be dropped into it', () => {
    const bands = bandsOf([issue({ week: 'Woche 1' })], WEEKS, true)
    expect(bands.map((band) => band.label)).toEqual(['Woche 1', 'Woche 2'])
    expect(bands[1]!.issues).toEqual([])
  })

  it('collects issues without a week in their own band at the end', () => {
    const bands = bandsOf([issue({ key: 'a', week: null }), issue({ key: 'b' })], WEEKS, true)
    expect(bands.map((band) => band.label)).toEqual(['Woche 1', 'Woche 2', 'ohne Woche'])
  })

  it('adds no band without a week while every issue has one', () => {
    expect(bandsOf([], WEEKS, true).map((band) => band.label)).toEqual(WEEKS)
  })

  it('never loses an issue between the bands', () => {
    const issues = [
      issue({ key: 'a', week: 'Woche 1' }),
      issue({ key: 'b', week: 'Woche 2' }),
      issue({ key: 'c', week: null }),
    ]
    const counted = bandsOf(issues, WEEKS).reduce((total, band) => total + band.issues.length, 0)
    expect(counted).toBe(3)
  })
})

describe('weekName', () => {
  const english = (number: string) => `Week ${number}`

  it('names a numbered week in the board language and leaves any other component as it is', () => {
    expect(weekName('Woche 2', english)).toBe('Week 2')
    expect(weekName(' woche 10 ', english)).toBe('Week 10')
    expect(weekName('Week 1', (number) => `Woche ${number}`)).toBe('Woche 1')
    expect(weekName('Backlog', english)).toBe('Backlog')
    expect(weekName('Woche 2b', english)).toBe('Woche 2b')
  })
})

describe('openBand', () => {
  const bands = bandsOf([issue({ key: 'a' }), issue({ key: 'b', week: 'Woche 2' })], WEEKS)

  it('opens the first week while more than a week of the sprint is left', () => {
    expect(openBand(bands, WEEKS, 6)).toBe('Woche 1')
  })

  it('opens the second week once a week or less is left', () => {
    expect(openBand(bands, WEEKS, 5)).toBe('Woche 2')
  })

  it('opens the first week when the sprint says nothing about its length', () => {
    expect(openBand(bands, WEEKS, null)).toBe('Woche 1')
  })

  it('falls back to the first band when the wanted week holds nothing', () => {
    const only = bandsOf([issue({ key: 'a', week: 'Woche 1' })], WEEKS)
    expect(openBand(only, WEEKS, 1)).toBe('Woche 1')
  })

  it('opens nothing when the board is empty', () => {
    expect(openBand([], WEEKS, 3)).toBeNull()
  })
})

describe('Stories', () => {
  it('splits the board horizontally by week', () => {
    render(
      <Stories
        issues={[
          issue({ key: 'KI-1', week: 'Woche 1' }),
          issue({ key: 'KI-2', week: 'Woche 2', lane: 'doing' }),
        ]}
        weeks={WEEKS}
      />,
    )
    expect(screen.getByText('Woche 1')).toBeInTheDocument()
    expect(screen.getByText('Woche 2')).toBeInTheDocument()
  })

  it('counts the points of each band separately', () => {
    render(
      <Stories
        issues={[
          issue({ key: 'KI-1', week: 'Woche 1', points: 8 }),
          issue({ key: 'KI-2', week: 'Woche 1', points: 5 }),
          issue({ key: 'KI-3', week: 'Woche 2', points: 3 }),
        ]}
        weeks={WEEKS}
      />,
    )
    const bandTotal = (label: string) =>
      screen.getByText(label).parentElement!.querySelector('.num')!.textContent
    expect(bandTotal('Woche 1')).toBe('13 P')
    expect(bandTotal('Woche 2')).toBe('3 P')
  })

  it('counts a lane across both weeks in the column header', () => {
    render(
      <Stories
        issues={[
          issue({ key: 'KI-1', week: 'Woche 1', lane: 'todo' }),
          issue({ key: 'KI-2', week: 'Woche 2', lane: 'todo' }),
        ]}
        weeks={WEEKS}
      />,
    )
    const heading = screen.getByRole('heading', { name: /To Do/ })
    expect(within(heading).getByText('2')).toBeInTheDocument()
  })

  it('puts a flagged issue in the critical colour, not the season accent', () => {
    render(<Stories issues={[issue({ flagged: true })]} weeks={WEEKS} />)
    expect(screen.getByTitle('blockiert')).toBeInTheDocument()
  })

  it('shows the jira avatar when there is one', () => {
    render(<Stories issues={[issue({ avatar: '/api/avatar?url=x' })]} weeks={WEEKS} />)
    expect(screen.getByRole('img', { name: 'J. Beck' })).toHaveAttribute(
      'src',
      '/api/avatar?url=x',
    )
  })

  it('falls back to the initials when jira has no avatar', () => {
    render(<Stories issues={[issue({ avatar: null })]} weeks={WEEKS} />)
    expect(screen.queryByRole('img', { name: 'J. Beck' })).not.toBeInTheDocument()
    expect(screen.getByText('JB')).toBeInTheDocument()
  })

  /*
   * A lane taller than the tile used to be cut off without a hint. jsdom lays
   * nothing out, so the classes are the only lever - and they are the whole
   * fix: the bar needs the capped row above it as much as the overflow itself.
   */
  it('lets a lane scroll instead of cutting its cards off', () => {
    render(<Stories issues={[issue({ week: 'Woche 1' })]} weeks={WEEKS} />)
    const lane = screen.getByRole('list', { name: 'To Do · Woche 1' })

    expect(lane.className).toContain('scroller')
    expect(lane.className).toContain('min-h-0')
    expect(lane.className).not.toContain('overflow-hidden')
  })

  it('caps the lane row, so the lane cannot just grow taller', () => {
    render(<Stories issues={[issue({ week: 'Woche 1' })]} weeks={WEEKS} />)
    const lanes = screen.getByRole('list', { name: 'To Do · Woche 1' }).parentElement!

    expect(lanes.className).toContain('grid-rows-[minmax(0,1fr)]')
  })
})

describe('Stories accordion', () => {
  const both = [
    issue({ key: 'KI-1', week: 'Woche 1' }),
    issue({ key: 'KI-2', week: 'Woche 2' }),
  ]

  it('shows the cards of one week only, so they fit the panel', () => {
    render(<Stories issues={both} weeks={WEEKS} workdaysLeft={8} />)
    expect(screen.getByText('KI-1')).toBeInTheDocument()
    expect(screen.queryByText('KI-2')).not.toBeInTheDocument()
  })

  it('opens the week the sprint is actually in', () => {
    render(<Stories issues={both} weeks={WEEKS} workdaysLeft={3} />)
    expect(screen.queryByText('KI-1')).not.toBeInTheDocument()
    expect(screen.getByText('KI-2')).toBeInTheDocument()
  })

  it('swaps the open week when the other chip is clicked', () => {
    render(<Stories issues={both} weeks={WEEKS} workdaysLeft={8} />)

    fireEvent.click(screen.getByText('Woche 2'))

    expect(screen.getByText('KI-2')).toBeInTheDocument()
    expect(screen.queryByText('KI-1')).not.toBeInTheDocument()
    expect(screen.getByText('Woche 1')).toHaveAttribute('aria-expanded', 'false')
  })

  const openChip = () =>
    screen.getAllByRole('button').filter((chip) => chip.getAttribute('aria-expanded') === 'true').map((chip) => chip.textContent)

  it('opens the other week instead of closing the open one', () => {
    render(<Stories issues={both} weeks={WEEKS} workdaysLeft={8} />)
    expect(screen.getByText('Woche 1')).toHaveAttribute('title', 'Zu Woche 2 wechseln')

    fireEvent.click(screen.getByText('Woche 1'))
    expect(openChip()).toEqual(['Woche 2'])
    expect(screen.getByText('KI-2')).toBeInTheDocument()
    expect(screen.queryByText('KI-1')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('Woche 2'))
    expect(openChip()).toEqual(['Woche 1'])
  })

  it('walks through all three bands when an issue sits in no week', () => {
    render(<Stories issues={[...both, issue({ key: 'KI-9', week: null })]} weeks={WEEKS} workdaysLeft={8} />)
    expect(screen.getByText('ohne Woche')).toHaveAttribute('title', 'ohne Woche ausklappen')

    fireEvent.click(screen.getByText('Woche 1'))
    expect(openChip()).toEqual(['Woche 2'])
    expect(screen.getByText('Woche 2')).toHaveAttribute('title', 'Zu ohne Woche wechseln')

    fireEvent.click(screen.getByText('Woche 2'))
    expect(openChip()).toEqual(['ohne Woche'])
    expect(screen.getByText('KI-9')).toBeInTheDocument()

    fireEvent.click(screen.getByText('ohne Woche'))
    expect(openChip()).toEqual(['Woche 1'])
  })

  it('keeps the only week open when there is nothing to switch to', () => {
    render(<Stories issues={[issue({ key: 'KI-1', week: 'Woche 1' })]} weeks={WEEKS} />)
    const chip = screen.getByText('Woche 1')
    expect(chip).not.toHaveAttribute('title')

    fireEvent.click(chip)

    expect(chip).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('KI-1')).toBeInTheDocument()
  })

  it('shows no week chip at all for a team that plans without weeks', () => {
    render(<Stories issues={[issue({ key: 'KI-9', week: null })]} weeks={[]} />)
    expect(screen.queryByText('ohne Woche')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'To Do · ohne Woche' })).toHaveTextContent('KI-9')
  })

  it('shows no chip either when no issue sits in any of the configured weeks', () => {
    render(<Stories issues={[issue({ key: 'KI-9', week: null })]} weeks={WEEKS} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says how many issues a closed week hides', () => {
    render(
      <Stories
        issues={[...both, issue({ key: 'KI-3', week: 'Woche 2' })]}
        weeks={WEEKS}
        workdaysLeft={8}
      />,
    )
    expect(screen.getByText('2 Vorgänge')).toBeInTheDocument()
  })

  it('keeps counting the points of a closed week in its chip row', () => {
    render(<Stories issues={both} weeks={WEEKS} workdaysLeft={8} />)
    const row = screen.getByText('Woche 2').parentElement!
    expect(within(row).getByText('3 P')).toBeInTheDocument()
  })
})

describe('applyMoves', () => {
  it('shows an issue in the column it was dropped into', () => {
    const moved = applyMoves([issue({ key: 'KI-1', lane: 'todo' })], { 'KI-1': { lane: 'done' } })
    expect(moved[0]!.lane).toBe('done')
  })

  it('shows an issue in the week it was dropped into', () => {
    const moved = applyMoves([issue({ key: 'KI-1', week: 'Woche 1' })], {
      'KI-1': { week: 'Woche 2' },
    })
    expect(moved[0]!.week).toBe('Woche 2')
  })

  it('keeps the column when only the week was moved', () => {
    const moved = applyMoves([issue({ key: 'KI-1', lane: 'doing' })], {
      'KI-1': { week: 'Woche 2' },
    })
    expect(moved[0]!.lane).toBe('doing')
  })

  it('leaves every other issue untouched', () => {
    const rows = [issue({ key: 'KI-1' }), issue({ key: 'KI-2', lane: 'doing' })]
    expect(applyMoves(rows, { 'KI-1': { lane: 'done' } })[1]!.lane).toBe('doing')
  })

  it('ignores a move for an issue that is no longer on the board', () => {
    const rows = [issue({ key: 'KI-1', lane: 'todo' })]
    expect(applyMoves(rows, { 'KI-9': { lane: 'done' } })).toEqual(rows)
  })
})

describe('Stories drag and drop', () => {
  const dataTransfer = () => {
    const store: Record<string, string> = {}
    return {
      setData: (type: string, value: string) => void (store[type] = value),
      getData: (type: string) => store[type] ?? '',
      effectAllowed: '',
      dropEffect: '',
    }
  }

  const dragTo = (key: string, lane: string, band = 'Woche 1') => {
    const transfer = dataTransfer()
    const card = screen.getByText(key).closest('a')!
    fireEvent.dragStart(card, { dataTransfer: transfer })
    const target = screen.getByRole('list', { name: `${lane} · ${band}` })
    fireEvent.dragOver(target, { dataTransfer: transfer })
    fireEvent.drop(target, { dataTransfer: transfer })
  }

  const laneOf = (key: string) =>
    screen.getByText(key).closest('ul')!.getAttribute('aria-label')

  it('tells jira which column the card was dropped into', () => {
    const onMove = vi.fn().mockResolvedValue(undefined)
    render(<Stories issues={[issue({ key: 'KI-1', lane: 'todo' })]} weeks={WEEKS} onMove={onMove} />)

    dragTo('KI-1', 'Erledigt')

    expect(onMove).toHaveBeenCalledWith('KI-1', 'done')
  })

  it('moves the card over before jira has answered', () => {
    let settle = () => {}
    const onMove = vi.fn().mockReturnValue(new Promise<void>((resolve) => (settle = resolve)))
    render(<Stories issues={[issue({ key: 'KI-1', lane: 'todo' })]} weeks={WEEKS} onMove={onMove} />)

    dragTo('KI-1', 'In Arbeit')

    expect(laneOf('KI-1')).toBe('In Arbeit · Woche 1')
    settle()
  })

  it('does not bother jira when the card lands in its own column', () => {
    const onMove = vi.fn().mockResolvedValue(undefined)
    render(<Stories issues={[issue({ key: 'KI-1', lane: 'todo' })]} weeks={WEEKS} onMove={onMove} />)

    dragTo('KI-1', 'To Do')

    expect(onMove).not.toHaveBeenCalled()
  })

  it('puts the card back and says so when jira refuses', async () => {
    const onMove = vi.fn().mockRejectedValue(new Error('Jira 403 Forbidden'))
    render(<Stories issues={[issue({ key: 'KI-1', lane: 'todo' })]} weeks={WEEKS} onMove={onMove} />)

    dragTo('KI-1', 'Erledigt')

    await waitFor(() => expect(laneOf('KI-1')).toBe('To Do · Woche 1'))
    expect(screen.getByTitle('Jira 403 Forbidden')).toBeInTheDocument()
  })

  it('moves the dragged card even when the browser hands over no payload', () => {
    const onMove = vi.fn().mockResolvedValue(undefined)
    render(<Stories issues={[issue({ key: 'KI-1', lane: 'todo' })]} weeks={WEEKS} onMove={onMove} />)

    const empty = { ...dataTransfer(), getData: () => '' }
    fireEvent.dragStart(screen.getByText('KI-1').closest('a')!, { dataTransfer: empty })
    const target = screen.getByRole('list', { name: 'Erledigt · Woche 1' })
    fireEvent.dragOver(target, { dataTransfer: empty })
    fireEvent.drop(target, { dataTransfer: empty })

    expect(onMove).toHaveBeenCalledWith('KI-1', 'done')
  })

  it('stays a read-only board when no handler is given', () => {
    render(<Stories issues={[issue({ key: 'KI-1' })]} weeks={WEEKS} />)
    expect(screen.getByText('KI-1').closest('a')).toHaveAttribute('draggable', 'false')
  })

  describe('onto a week', () => {
    const dragToWeek = (key: string, band: string) => {
      const transfer = dataTransfer()
      fireEvent.dragStart(screen.getByText(key).closest('a')!, { dataTransfer: transfer })
      const target = screen.getByText(band).parentElement!
      fireEvent.dragOver(target, { dataTransfer: transfer })
      fireEvent.drop(target, { dataTransfer: transfer })
    }

    it('tells jira which week the card was dropped on', () => {
      const onWeek = vi.fn().mockResolvedValue(undefined)
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      dragToWeek('KI-1', 'Woche 2')

      expect(onWeek).toHaveBeenCalledWith('KI-1', 'Woche 2')
    })

    it('takes the card out of the open week before jira has answered', () => {
      let settle = () => {}
      const onWeek = vi.fn().mockReturnValue(new Promise<void>((resolve) => (settle = resolve)))
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' }), issue({ key: 'KI-3', week: 'Woche 1' })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      dragToWeek('KI-1', 'Woche 2')

      expect(screen.queryByText('KI-1')).not.toBeInTheDocument()
      expect(within(screen.getByText('Woche 2').parentElement!).getByText('1 Vorgang')).toBeInTheDocument()
      settle()
    })

    it('does not bother jira when the card lands on its own week', () => {
      const onWeek = vi.fn().mockResolvedValue(undefined)
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      dragToWeek('KI-1', 'Woche 1')

      expect(onWeek).not.toHaveBeenCalled()
    })

    it('puts the card back into its week and says so when jira refuses', async () => {
      const onWeek = vi.fn().mockRejectedValue(new Error('Jira 400 Bad Request'))
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      dragToWeek('KI-1', 'Woche 2')

      await waitFor(() => expect(screen.getByText('KI-1')).toBeInTheDocument())
      expect(screen.getByTitle('Jira 400 Bad Request')).toBeInTheDocument()
    })

    it('moves a card into a week that is empty, which has no cards to drop between', () => {
      const onWeek = vi.fn().mockResolvedValue(undefined)
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      expect(screen.queryByText('Woche 2')).not.toBeInTheDocument()
      dragToWeek('KI-1', 'Woche 2')
      expect(onWeek).toHaveBeenCalledWith('KI-1', 'Woche 2')
    })

    it('takes the week away when the card is dropped on the band without one', () => {
      const onWeek = vi.fn().mockResolvedValue(undefined)
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' }), issue({ key: 'KI-9', week: null })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )

      dragToWeek('KI-1', 'ohne Woche')

      expect(onWeek).toHaveBeenCalledWith('KI-1', null)
    })

    it('opens a week again when the open band without a week runs empty', () => {
      const onWeek = vi.fn().mockReturnValue(new Promise(() => undefined))
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' }), issue({ key: 'KI-9', week: null })]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      )
      fireEvent.click(screen.getByText('ohne Woche'))

      dragToWeek('KI-9', 'Woche 2')

      expect(screen.queryByText('ohne Woche')).not.toBeInTheDocument()
      expect(screen.getByText('Woche 1')).toHaveAttribute('aria-expanded', 'true')
    })

    it('hides the empty week again once the card is let go elsewhere', () => {
      render(<Stories issues={[issue({ key: 'KI-1', week: 'Woche 1' })]} weeks={WEEKS} onWeek={vi.fn()} />)
      const card = screen.getByText('KI-1').closest('a')!
      fireEvent.dragStart(card, { dataTransfer: dataTransfer() })
      expect(screen.getByText('Woche 2')).toBeInTheDocument()
      fireEvent.dragEnd(card)
      expect(screen.queryByText('Woche 2')).not.toBeInTheDocument()
    })

    it('ignores a drop on a week when the board is read-only', () => {
      render(
        <Stories
          issues={[issue({ key: 'KI-1', week: 'Woche 1' }), issue({ key: 'KI-2', week: 'Woche 2' })]}
          weeks={WEEKS}
        />,
      )
      const transfer = dataTransfer()
      fireEvent.dragStart(screen.getByText('KI-1').closest('a')!, { dataTransfer: transfer })
      fireEvent.drop(screen.getByText('Woche 2').parentElement!, { dataTransfer: transfer })
      expect(screen.getByText('KI-1')).toBeInTheDocument()
    })
  })
})

describe('Stories opening the questlog', () => {
  const board = (onOpen?: (key: string) => void) =>
    render(<Stories issues={[issue({ key: 'KI-7' })]} weeks={WEEKS} onOpen={onOpen} />)

  const card = () => screen.getByText('KI-7').closest('a') as HTMLAnchorElement

  it('opens the questlog on a plain click instead of following the jira link', () => {
    const onOpen = vi.fn()
    board(onOpen)

    const followed = fireEvent.click(card())

    expect(onOpen).toHaveBeenCalledWith('KI-7')
    expect(followed).toBe(false)
  })

  it('still lets a modified click go to jira', () => {
    const onOpen = vi.fn()
    board(onOpen)

    expect(fireEvent.click(card(), { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(card(), { metaKey: true })).toBe(true)
    expect(fireEvent.click(card(), { shiftKey: true })).toBe(true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('keeps the jira link as it was when nobody listens', () => {
    board()

    expect(card()).toHaveAttribute('href', 'https://jira.example.com/browse/KI-1')
    expect(fireEvent.click(card())).toBe(true)
  })
})

describe('Stories in English', () => {
  it('names lanes, counts and weeks in English, though Jira keeps the German component', async () => {
    const onWeek = vi.fn().mockResolvedValue(undefined)
    render(
      inLang(
        'en',
        <Stories
          issues={[
            issue({ key: 'KI-1', week: null, flagged: true, assignee: null }),
            issue({ key: 'KI-2', week: 'Woche 1', lane: 'doing' }),
            issue({ key: 'KI-3', week: 'Woche 2', lane: 'doing' }),
          ]}
          weeks={WEEKS}
          workdaysLeft={8}
          onWeek={onWeek}
        />,
      ),
    )

    expect(screen.getByText('Sprint stories')).toBeInTheDocument()
    expect(screen.getByText('3 issues · 9 P')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.firstChild?.textContent)).toEqual(['To Do', 'In Progress', 'Done'])
    expect(screen.getByRole('button', { name: 'Week 1' })).toHaveAttribute('title', 'Switch to Week 2')
    expect(screen.getByRole('button', { name: 'no week' })).toHaveAttribute('title', 'Expand no week')
    expect(screen.queryByText(/Woche/)).not.toBeInTheDocument()
    expect(screen.getAllByText('1 issue')).toHaveLength(2)
    expect(screen.getByRole('list', { name: 'In Progress · Week 1' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Week 1' }))
    expect(screen.getByRole('button', { name: 'Week 2' })).toHaveAttribute('title', 'Switch to no week')

    const transfer = { setData: () => undefined, getData: () => 'KI-3', effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(screen.getByText('KI-3').closest('a')!, { dataTransfer: transfer })
    fireEvent.drop(screen.getByRole('button', { name: 'Week 1' }).parentElement!, { dataTransfer: transfer })
    expect(onWeek).toHaveBeenCalledWith('KI-3', 'Woche 1')
  })

  it('marks blocked and unassigned cards in English', () => {
    render(inLang('en', <Stories issues={[issue({ flagged: true, assignee: null })]} weeks={WEEKS} />))

    expect(screen.getByTitle('blocked')).toBeInTheDocument()
    expect(screen.getByTitle('unassigned')).toBeInTheDocument()
  })

  it('reports a failed move in English', async () => {
    render(inLang('en', <Stories issues={[issue()]} weeks={WEEKS} onMove={() => Promise.reject(new Error('nope'))} />))
    const card = screen.getByRole('link')
    fireEvent.dragStart(card)
    fireEvent.dragOver(screen.getByRole('list', { name: 'Done · Week 1' }))
    fireEvent.drop(screen.getByRole('list', { name: 'Done · Week 1' }))

    expect(await screen.findByText('Jira: move failed')).toHaveAttribute('title', 'nope')
  })
})
