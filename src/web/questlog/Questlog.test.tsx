import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PagePayload, Payload, PriorityChoice, Quest, QuestlogInfo } from '../../shared/questlog/types'
import { Questlog } from './Questlog'
import * as boardApi from '../api'
import * as api from './api'
import { en, StringsContext } from './strings'

vi.mock('./api')

const quest = (over: Partial<Quest>): Quest => ({
  key: 'PRO-1',
  title: 'Die Stunde der Abrechnung',
  project: 'PRO',
  projectName: 'Produkt',
  seriesKey: 'PRO-100',
  seriesName: 'Krieg der Dornen',
  level: 110,
  difficulty: 'deadly',
  state: 'available',
  points: 11,
  priority: 'Major',
  issueType: 'Story',
  status: 'Open',
  assignee: null,
  giver: 'Anduin Wrynn',
  objective: 'Sprich mit Mathias Shaw.',
  description: '',
  labels: [],
  coins: { gold: 12, silver: 50, copper: 0 },
  webUrl: 'https://jira.test/browse/PRO-1',
  ...over,
})

const info: QuestlogInfo = {
  pages: [
    { id: 'ki', title: 'KI', canCreate: true, sprint: true },
    { id: 'lesen', title: 'Chronik', canCreate: false, sprint: false },
  ],
  refreshSeconds: 0,
  canDraft: true,
}

const payload = (quests: Quest[], over: Partial<PagePayload> = {}): Payload<PagePayload> => ({
  data: {
    page: { id: 'ki', title: 'KI', canCreate: true, sprint: false },
    jql: 'sprint = 99',
    chapter: 'Sprint 12',
    series: [{ key: 'PRO-100', name: 'Krieg der Dornen', webUrl: 'https://jira.test/browse/PRO-100', epic: null, quests }],
    total: quests.length,
    complete: quests.filter((entry) => entry.state === 'complete').length,
    rewards: {},
    ...over,
  },
  fetchedAt: '2026-10-26T08:00:00.000Z',
  stale: false,
  error: null,
})

const scheme: PriorityChoice = {
  options: [
    { id: '1', name: 'Blocker' },
    { id: '2', name: 'Kritisch' },
    { id: '3', name: 'Mittel' },
    { id: '4', name: 'Niedrig' },
  ],
  defaultId: null,
}

const quests = [quest({}), quest({ key: 'PRO-2', title: 'Der Seelenjäger', state: 'complete' })]
const taken = quest({ state: 'active', status: 'In Progress', assignee: 'Julien' })

beforeEach(() => {
  // Without the reset the call counts add up across the whole file.
  vi.resetAllMocks()
  vi.mocked(api.getQuestlog).mockResolvedValue(info)
  vi.mocked(api.getPage).mockResolvedValue(payload(quests))
  vi.mocked(api.getPriorities).mockResolvedValue({ story: scheme, epic: scheme })
  vi.mocked(api.getSeries).mockRejectedValue(new Error('not an epic'))
})

describe('Questlog in English', () => {
  const inEnglish = () =>
    render(
      <StringsContext value={en}>
        <Questlog />
      </StringsContext>,
    )

  it('labels the whole frame in English', async () => {
    inEnglish()

    expect(await screen.findByText('Quests: 1/2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create quest' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Show Map/ })).toBeInTheDocument()
  })

  it('labels the parchment and its actions in English', async () => {
    inEnglish()
    await screen.findByText('Quests: 1/2')

    expect(await screen.findByText('Quest giver')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rewards' })).toBeInTheDocument()
    expect(screen.getByText('Story points', { selector: 'dt' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Accept quest' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abandon quest' })).toBeInTheDocument()
  })

  it('leaves the ticket text alone — only the frame is translated', async () => {
    inEnglish()

    expect(await screen.findByRole('heading', { name: 'Die Stunde der Abrechnung' })).toBeInTheDocument()
    expect(screen.getByText('Sprich mit Mathias Shaw.')).toBeInTheDocument()
    expect(screen.getAllByText('Krieg der Dornen').length).toBeGreaterThan(0)
  })

  it('says it in English when taking a quest fails', async () => {
    vi.mocked(api.acceptQuest).mockResolvedValue({
      key: 'PRO-1',
      status: null,
      assignee: 'Julien',
    })
    inEnglish()
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Accept quest' }))

    expect(await screen.findByText('Julien took PRO-1')).toBeInTheDocument()
  })
})

const openForm = async () => {
  render(<Questlog />)
  await screen.findByText('Quests: 1/2')
  await userEvent.click(screen.getByRole('button', { name: 'Quest erstellen' }))
}

describe('Questlog', () => {
  it('opens the first page and selects the first quest', async () => {
    render(<Questlog />)

    expect(await screen.findByText('Quests: 1/2')).toBeInTheDocument()
    // The quest is picked in a follow-up render, so this has to be awaited too.
    expect(
      await screen.findByRole('heading', { name: 'Die Stunde der Abrechnung' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Sprich mit Mathias Shaw.')).toBeInTheDocument()
  })

  it('keeps the banner to the plain word, sprint and all out of it', async () => {
    render(<Questlog />)
    const banner = await screen.findByRole('heading', { level: 1 })
    expect(banner).toHaveTextContent(/^Questlog$/)
    // The sprint is not lost, it only moved out of the way.
    expect(await screen.findByTitle('Sprint 12')).toHaveTextContent('Quests: 1/2')
  })

  it('switches the book to another page', async () => {
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(screen.getByRole('tab', { name: /Chronik/ }))

    expect(screen.getByRole('tab', { name: /Chronik/ })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(api.getPage).toHaveBeenCalledWith('lesen'))
  })

  it('cycles the filter and hides what does not match', async () => {
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    // Only "Alle" is ticked; every narrower filter leaves the box empty.
    expect(screen.getByRole('button', { name: /Alle/ })).toHaveTextContent('−')

    await userEvent.click(screen.getByRole('button', { name: /Alle/ }))

    expect(screen.getByRole('button', { name: /Offen/ })).not.toHaveTextContent('−')
    expect(screen.queryByRole('button', { name: /Seelenjäger/ })).not.toBeInTheDocument()
  })

  it('is the whole app — there is no control to close the book', async () => {
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    const banner = screen.getByRole('heading', { level: 1 })
    expect(banner.parentElement!.querySelector('button')).toBeNull()
  })

  it('hands out a quest and makes the giver its reporter', async () => {
    vi.mocked(api.createQuest).mockResolvedValue({
      key: 'PRO-77',
      webUrl: 'https://jira.test/browse/PRO-77',
    })
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Hilf mir')
    await userEvent.type(screen.getByLabelText('Auftrag'), 'Sprich mit Shaw.')
    await userEvent.type(screen.getByLabelText('Story Points'), '5')
    await userEvent.selectOptions(await screen.findByLabelText('Priorität'), 'Blocker')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    await waitFor(() =>
      expect(api.createQuest).toHaveBeenCalledWith('ki', {
        kind: 'story',
        title: 'Hilf mir',
        description: 'Sprich mit Shaw.',
        points: 5,
        priority: '1',
      }),
    )
    expect(await screen.findByText(/PRO-77 ist vergeben/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // Without the reload the new quest would not show up until the next poll.
    await waitFor(() => expect(api.getPage).toHaveBeenCalledTimes(2))
  })

  it('keeps the form open and shows what Jira complained about', async () => {
    vi.mocked(api.createQuest).mockRejectedValue(new Error('Jira 403 Forbidden'))
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Hilf mir')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    expect(await screen.findByText('Jira 403 Forbidden')).toBeInTheDocument()
    expect(screen.getByLabelText('Titel')).toBeInTheDocument()
  })

  it('names the running sprint of the board it hands out into', async () => {
    await openForm()

    expect(screen.getByRole('heading', { name: 'Neue Quest im aktuellen KI Sprint' })).toBeInTheDocument()
    await waitFor(() => expect(api.getPriorities).toHaveBeenCalledWith('ki'))
  })

  it('offers the priorities of this project and starts on medium', async () => {
    await openForm()

    const priority = screen.getByLabelText('Priorität')
    await waitFor(() => expect(priority).toHaveValue('3'))
    expect([...priority.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Jira-Vorgabe',
      'Blocker',
      'Kritisch',
      'Mittel',
      'Niedrig',
    ])
  })

  it("starts on the project's own default when Jira names one", async () => {
    vi.mocked(api.getPriorities).mockResolvedValue({ story: { ...scheme, defaultId: '4' }, epic: scheme })
    vi.mocked(api.createQuest).mockResolvedValue({ key: 'PRO-77', webUrl: '' })
    await openForm()

    await waitFor(() => expect(screen.getByLabelText('Priorität')).toHaveValue('4'))
    await userEvent.type(screen.getByLabelText('Titel'), 'Hilf mir')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    await waitFor(() => expect(api.createQuest).toHaveBeenCalledWith('ki', expect.objectContaining({ priority: '4' })))
  })

  it('leaves the priority to Jira when the list cannot be read', async () => {
    vi.mocked(api.getPriorities).mockRejectedValue(new Error('403'))
    vi.mocked(api.createQuest).mockResolvedValue({ key: 'PRO-77', webUrl: '' })
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Hilf mir')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    await waitFor(() => expect(api.createQuest).toHaveBeenCalledWith('ki', expect.objectContaining({ priority: null })))
  })

  it('asks for the priorities again when the dialog is reopened after a failure', async () => {
    vi.mocked(api.getPriorities).mockRejectedValueOnce(new Error('403'))
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Quest erstellen' }))

    await waitFor(() => expect(screen.getByLabelText('Priorität')).toHaveValue('3'))
    expect(api.getPriorities).toHaveBeenCalledTimes(2)
  })

  it('asks for the priorities only once while they are known', async () => {
    await openForm()
    await waitFor(() => expect(screen.getByLabelText('Priorität')).toHaveValue('3'))
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Quest erstellen' }))

    expect(api.getPriorities).toHaveBeenCalledTimes(1)
  })

  it('shows what the quest will pay in coins, growing with points and priority', async () => {
    await openForm()
    await waitFor(() => expect(screen.getByLabelText('Priorität')).toHaveValue('3'))
    const preview = () => document.querySelector('.reward-preview')!
    const coins = () =>
      [...preview().querySelectorAll('.coins b')].map(
        (coin) => `${coin.textContent} ${coin.querySelector('svg')!.getAttribute('aria-label')}`,
      )

    expect(preview()).toHaveTextContent(/^Belohnung:0$/)
    expect(coins()).toEqual(['0 Kupfer'])

    await userEvent.type(screen.getByLabelText('Story Points'), '3')
    expect(preview()).not.toHaveTextContent('XP')
    expect(coins()).toEqual(['90 Silber'])

    await userEvent.selectOptions(screen.getByLabelText('Priorität'), 'Kritisch')
    expect(coins()).toEqual(['1 Gold', '80 Silber'])
  })

  it('hands out a quest chain as an epic, without an estimate of its own', async () => {
    vi.mocked(api.createQuest).mockResolvedValue({ key: 'PRO-200', webUrl: '' })
    await openForm()

    await userEvent.type(screen.getByLabelText('Story Points'), '5')
    await userEvent.click(screen.getByRole('radio', { name: 'Questreihe' }))

    expect(screen.queryByLabelText('Story Points')).not.toBeInTheDocument()
    expect(screen.getByText('Belohnung: die Summe der Quests in dieser Reihe')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Titel'), 'Der lange Marsch')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    await waitFor(() =>
      expect(api.createQuest).toHaveBeenCalledWith('ki', expect.objectContaining({ kind: 'epic', points: null })),
    )
  })

  it('lets the AI write the quest up, and the text stays editable before it is handed out', async () => {
    vi.mocked(api.draftQuest).mockResolvedValue({
      title: 'Der Fluch der verlorenen Umlaute',
      description: 'Die Gilde klagt.\n\nh4. Ziel\nUmlaute werden gefunden.',
    })
    vi.mocked(api.createQuest).mockResolvedValue({ key: 'PRO-78', webUrl: '' })
    await openForm()

    await userEvent.type(screen.getByLabelText('Titel'), 'Suche')
    await userEvent.type(screen.getByLabelText('Auftrag'), 'Umlaute kaputt')
    await userEvent.type(screen.getByLabelText('Story Points'), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Ausformulieren' }))

    expect(api.draftQuest).toHaveBeenCalledWith('ki', { kind: 'story', title: 'Suche', brief: 'Umlaute kaputt', points: 2 }, 'de')
    expect(await screen.findByLabelText('Titel')).toHaveValue('Der Fluch der verlorenen Umlaute')
    expect(screen.getByLabelText('Auftrag')).toHaveValue('Die Gilde klagt.\n\nh4. Ziel\nUmlaute werden gefunden.')
    expect(screen.getByText('Entwurf der KI — vor dem Aushändigen gegenlesen')).toBeInTheDocument()
    expect(api.createQuest).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Titel'), '!')
    await userEvent.click(screen.getByRole('button', { name: 'Aushändigen' }))

    await waitFor(() =>
      expect(api.createQuest).toHaveBeenCalledWith(
        'ki',
        expect.objectContaining({
          title: 'Der Fluch der verlorenen Umlaute!',
          description: 'Die Gilde klagt.\n\nh4. Ziel\nUmlaute werden gefunden.',
        }),
      ),
    )
  })

  it('lets the orders field grow with a drafted text', async () => {
    vi.mocked(api.draftQuest).mockResolvedValue({ title: 'Entwurf', description: Array.from({ length: 9 }, () => 'x').join('\n') })
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Suche')
    expect(screen.getByLabelText('Auftrag')).toHaveAttribute('rows', '5')

    await userEvent.click(screen.getByRole('button', { name: 'Ausformulieren' }))

    await waitFor(() => expect(screen.getByLabelText('Auftrag')).toHaveAttribute('rows', '10'))
  })

  it('brings the own words back when the draft is discarded', async () => {
    vi.mocked(api.draftQuest).mockResolvedValue({ title: 'Entwurf', description: 'Text' })
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Suche')
    await userEvent.type(screen.getByLabelText('Auftrag'), 'kaputt')
    await userEvent.click(screen.getByRole('button', { name: 'Ausformulieren' }))
    await screen.findByText('Entwurf der KI — vor dem Aushändigen gegenlesen')

    await userEvent.click(screen.getByRole('button', { name: 'Entwurf verwerfen' }))

    expect(screen.getByLabelText('Titel')).toHaveValue('Suche')
    expect(screen.getByLabelText('Auftrag')).toHaveValue('kaputt')
    expect(screen.queryByRole('button', { name: 'Entwurf verwerfen' })).not.toBeInTheDocument()
  })

  it('says why the draft failed and keeps what was typed', async () => {
    vi.mocked(api.draftQuest).mockRejectedValue(new Error('LLM_API_KEY ist nicht gesetzt'))
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Suche')

    await userEvent.click(screen.getByRole('button', { name: 'Ausformulieren' }))

    expect(await screen.findByText('LLM_API_KEY ist nicht gesetzt')).toBeInTheDocument()
    expect(screen.getByLabelText('Titel')).toHaveValue('Suche')
  })

  it('offers no drafting while there is nothing to write up', async () => {
    await openForm()

    expect(screen.getByRole('button', { name: 'Ausformulieren' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Auftrag'), 'x')
    expect(screen.getByRole('button', { name: 'Ausformulieren' })).toBeEnabled()
  })

  it('offers no drafting without an LLM key on the server', async () => {
    vi.mocked(api.getQuestlog).mockResolvedValue({ ...info, canDraft: false })
    await openForm()

    expect(screen.queryByRole('button', { name: 'Ausformulieren' })).not.toBeInTheDocument()
  })

  it('starts the form blank when it is opened again', async () => {
    await openForm()
    await userEvent.type(screen.getByLabelText('Titel'), 'Verworfen')
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    await userEvent.click(screen.getByRole('button', { name: 'Quest erstellen' }))

    expect(screen.getByLabelText('Titel')).toHaveValue('')
  })

  it('takes a quest and reloads the page', async () => {
    vi.mocked(api.acceptQuest).mockResolvedValue({
      key: 'PRO-1',
      status: 'In Progress',
      assignee: 'Julien',
    })
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Quest annehmen' }))

    await waitFor(() => expect(api.acceptQuest).toHaveBeenCalledWith('ki', 'PRO-1'))
    expect(await screen.findByText(/PRO-1 übernimmt Julien, Status In Progress/)).toBeInTheDocument()
    // The assignee and the status changed; the cached page still shows the old one.
    await waitFor(() => expect(api.getPage).toHaveBeenCalledTimes(2))
  })

  it('leaves the status out of the notice when no transition fitted', async () => {
    vi.mocked(api.acceptQuest).mockResolvedValue({ key: 'PRO-1', status: null, assignee: 'Julien' })
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Quest annehmen' }))

    expect(await screen.findByText('PRO-1 übernimmt Julien')).toBeInTheDocument()
  })

  it('says why taking a quest failed', async () => {
    vi.mocked(api.acceptQuest).mockRejectedValue(new Error('Jira 403 Forbidden'))
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Quest annehmen' }))

    expect(await screen.findByText('Jira 403 Forbidden')).toBeInTheDocument()
  })

  it('hands a quest in and reloads the page', async () => {
    vi.mocked(api.getPage).mockResolvedValue(payload([taken, quests[1]!]))
    vi.mocked(api.completeQuest).mockResolvedValue({ key: 'PRO-1', status: 'Done' })
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Quest abgeben' }))

    await waitFor(() => expect(api.completeQuest).toHaveBeenCalledWith('ki', 'PRO-1'))
    expect(await screen.findByText('PRO-1 ist abgegeben, Status Done')).toBeInTheDocument()
    // The status changed; the cached page still shows the old one.
    await waitFor(() => expect(api.getPage).toHaveBeenCalledTimes(2))
  })

  it('says why handing a quest in failed', async () => {
    vi.mocked(api.getPage).mockResolvedValue(payload([taken, quests[1]!]))
    vi.mocked(api.completeQuest).mockRejectedValue(
      new Error('PRO-1 has no transition into a done status'),
    )
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(await screen.findByRole('button', { name: 'Quest abgeben' }))

    expect(
      await screen.findByText('PRO-1 has no transition into a done status'),
    ).toBeInTheDocument()
    // A failed hand-in must not be mistaken for a done quest.
    expect(api.getPage).toHaveBeenCalledTimes(1)
  })

  it('cannot hand in a quest that was rewarded before', async () => {
    vi.mocked(api.getPage).mockResolvedValue(payload([taken], { rewards: { 'PRO-1': 'paid' } }))
    render(<Questlog />)

    expect(await screen.findByRole('button', { name: 'Quest abgeben' })).toBeDisabled()
  })

  describe('abandoning', () => {
    const handedIn = quest({ state: 'complete', status: 'Done', assignee: 'Julien' })
    const warning = () => screen.queryByRole('dialog', { name: 'PRO-1 abbrechen?' })
    const abandonButton = async () => {
      const button = await screen.findByRole('button', { name: 'Quest abbrechen' })
      await waitFor(() => expect(button).toBeEnabled())
      return button
    }

    it('gives an accepted quest back without asking and reloads the page', async () => {
      vi.mocked(api.getPage).mockResolvedValue(payload([taken]))
      vi.mocked(api.abandonQuest).mockResolvedValue({ key: 'PRO-1', status: 'Open' })
      render(<Questlog />)

      await userEvent.click(await abandonButton())

      await waitFor(() => expect(api.abandonQuest).toHaveBeenCalledWith('ki', 'PRO-1'))
      expect(warning()).not.toBeInTheDocument()
      expect(await screen.findByText('PRO-1 ist abgebrochen und wieder frei, Status Open')).toBeInTheDocument()
      await waitFor(() => expect(api.getPage).toHaveBeenCalledTimes(2))
    })

    it('warns before a handed in quest loses its reward', async () => {
      vi.mocked(api.getPage).mockResolvedValue(payload([handedIn], { rewards: { 'PRO-1': 'pending' } }))
      vi.mocked(api.abandonQuest).mockResolvedValue({ key: 'PRO-1', status: 'Open' })
      render(<Questlog />)

      await userEvent.click(await abandonButton())

      expect(warning()).toHaveTextContent('verfällt die Belohnung')
      expect(api.abandonQuest).not.toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Trotzdem abbrechen' }))

      await waitFor(() => expect(api.abandonQuest).toHaveBeenCalledWith('ki', 'PRO-1'))
      expect(warning()).not.toBeInTheDocument()
    })

    it('keeps the handed in quest when the warning is turned down', async () => {
      vi.mocked(api.getPage).mockResolvedValue(payload([handedIn]))
      render(<Questlog />)

      await userEvent.click(await abandonButton())
      await userEvent.click(screen.getByRole('button', { name: 'Behalten' }))

      expect(warning()).not.toBeInTheDocument()
      expect(api.abandonQuest).not.toHaveBeenCalled()
    })

    it('says why abandoning failed', async () => {
      vi.mocked(api.getPage).mockResolvedValue(payload([taken]))
      vi.mocked(api.abandonQuest).mockRejectedValue(new Error('PRO-1 belongs to Anna, not to you'))
      render(<Questlog />)

      await userEvent.click(await abandonButton())

      expect(await screen.findByText('PRO-1 belongs to Anna, not to you')).toBeInTheDocument()
    })
  })

  describe('an epic on the sheet', () => {
    const epic = quest({
      key: 'PRO-100',
      title: 'Krieg der Dornen',
      issueType: 'Epic',
      status: 'In Progress',
      objective: 'Die Horde marschiert.',
      description: 'Halte die Linie.',
      seriesKey: null,
      seriesName: null,
    })

    const withEpic = () =>
      vi.mocked(api.getPage).mockResolvedValue(
        payload(quests, {
          series: [
            {
              key: 'PRO-100',
              name: 'Krieg der Dornen',
              webUrl: 'https://jira.test/browse/PRO-100',
              epic,
              quests,
            },
          ],
        }),
      )

    it('reads the epic on the parchment instead of opening Jira', async () => {
      withEpic()
      render(<Questlog />)
      await screen.findByText('Quests: 1/2')

      await userEvent.click(screen.getByRole('button', { name: 'Krieg der Dornen' }))

      expect(await screen.findByRole('heading', { name: 'Krieg der Dornen' })).toBeInTheDocument()
      expect(screen.getByText('Die Horde marschiert.')).toBeInTheDocument()
      expect(screen.getByText('Halte die Linie.')).toBeInTheDocument()
    })

    it('greys both actions out, because an epic is read and not taken', async () => {
      withEpic()
      render(<Questlog />)
      await screen.findByText('Quests: 1/2')

      await userEvent.click(screen.getByRole('button', { name: 'Krieg der Dornen' }))

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Quest annehmen' })).toBeDisabled(),
      )
      expect(screen.getByRole('button', { name: 'Quest abbrechen' })).toBeDisabled()
    })

    it('goes back to a story and hands the buttons back', async () => {
      withEpic()
      render(<Questlog />)
      await screen.findByText('Quests: 1/2')

      await userEvent.click(screen.getByRole('button', { name: 'Krieg der Dornen' }))
      await userEvent.click(screen.getByRole('button', { name: /Seelenjäger/ }))

      expect(await screen.findByRole('heading', { name: 'Der Seelenjäger' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Quest abbrechen' })).toBeEnabled()
    })
  })

  it('does not offer to create quests on a read-only page', async () => {
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(screen.getByRole('tab', { name: /Chronik/ }))

    expect(screen.getByRole('button', { name: 'Quest erstellen' })).toBeDisabled()
  })

  it('says why a page stayed empty', async () => {
    vi.mocked(api.getPage).mockRejectedValue(new Error('Jira 502 Bad Gateway'))
    render(<Questlog />)
    expect(await screen.findByText(/Jira 502 Bad Gateway/)).toBeInTheDocument()
  })

  it('warns that a stale page is being shown', async () => {
    vi.mocked(api.getPage).mockResolvedValue({
      ...payload(quests),
      stale: true,
      error: 'Jira 502 Bad Gateway',
    })
    render(<Questlog />)
    expect(await screen.findByText(/Stand ist älter: Jira 502/)).toBeInTheDocument()
  })
})

describe('Questlog opened on a quest', () => {
  const chronicle = payload(
    [quest({ key: 'LES-4', title: 'Das Vorwort' }), quest({ key: 'LES-5', title: 'Die Chronik der Zeit' })],
    { page: { id: 'lesen', title: 'Chronik', canCreate: false, sprint: false } },
  )

  beforeEach(() => {
    vi.mocked(api.getPage).mockImplementation(async (id) => (id === 'lesen' ? chronicle : payload(quests)))
  })

  it('selects the given quest instead of the first one', async () => {
    render(<Questlog initialKey="PRO-2" />)

    expect(await screen.findByRole('heading', { name: 'Der Seelenjäger' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Die Stunde der Abrechnung' })).not.toBeInTheDocument()
  })

  it('turns to the page that holds the quest', async () => {
    render(<Questlog initialKey="LES-5" />)

    expect(await screen.findByRole('heading', { name: 'Die Chronik der Zeit' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chronik' })).toHaveAttribute('aria-selected', 'true')
  })

  it('falls back to the first quest of the last page when no page holds it', async () => {
    render(<Questlog initialKey="XYZ-9" />)

    expect(await screen.findByRole('heading', { name: 'Das Vorwort' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Chronik' })).toHaveAttribute('aria-selected', 'true')
  })

  it('stops looking once a page is picked by hand', async () => {
    vi.mocked(api.getQuestlog).mockResolvedValue({
      ...info,
      pages: [...info.pages, { id: 'anhang', title: 'Anhang', canCreate: false, sprint: false }],
    })
    vi.mocked(api.getPage).mockImplementation((id) =>
      id === 'ki'
        ? new Promise(() => undefined)
        : Promise.resolve(
            id === 'lesen'
              ? chronicle
              : payload([quest({ key: 'PRO-2', title: 'Der Seelenjäger' })], {
                  page: { id: 'anhang', title: 'Anhang', canCreate: false, sprint: false },
                }),
          ),
    )
    render(<Questlog initialKey="PRO-2" />)

    await userEvent.click(await screen.findByRole('tab', { name: 'Chronik' }))

    expect(await screen.findByRole('heading', { name: 'Das Vorwort' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('tab', { name: 'Chronik' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('heading', { name: 'Der Seelenjäger' })).not.toBeInTheDocument()
  })
})

describe('Questlog opened on an epic', () => {
  const thorns = quest({ key: 'PRO-100', title: 'Krieg der Dornen', issueType: 'Epic', webUrl: 'https://jira.test/browse/PRO-100' })
  const crown = quest({ key: 'PRO-300', title: 'Die Dornenkrone', issueType: 'Epic', webUrl: 'https://jira.test/browse/PRO-300' })
  const call = quest({ key: 'PRO-301', title: 'Der Ruf', seriesKey: 'PRO-300', seriesName: 'Die Dornenkrone' })
  const chain = { key: 'PRO-300', name: 'Die Dornenkrone', webUrl: 'https://jira.test/browse/PRO-300', epic: crown, quests: [call] }

  beforeEach(() => {
    vi.mocked(api.getPage).mockImplementation(async (id) => {
      const page = payload(id === 'lesen' ? [quest({ key: 'LES-4', title: 'Das Vorwort' })] : quests, { page: { id, title: id, canCreate: id === 'ki', sprint: false } })
      if (id === 'ki') page.data.series[0]!.epic = thorns
      return page
    })
  })

  it('selects an epic that heads a series on the page', async () => {
    render(<Questlog initialKey="PRO-100" />)

    expect(await screen.findByRole('heading', { name: 'Krieg der Dornen' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('heading', { name: 'Krieg der Dornen' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'KI' })).toHaveAttribute('aria-selected', 'true')
    expect(api.getSeries).not.toHaveBeenCalled()
  })

  it('fetches an epic no page holds and selects it, its stories listed above the page', async () => {
    vi.mocked(api.getSeries).mockResolvedValue(chain)
    render(<Questlog initialKey="PRO-300" />)

    expect(await screen.findByRole('heading', { name: 'Die Dornenkrone' })).toBeInTheDocument()
    expect(api.getSeries).toHaveBeenCalledWith('PRO-300')
    expect(screen.getByRole('button', { name: /Der Ruf/ })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Die Stunde der Abrechnung/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Die Dornenkrone' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'KI' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows a story of the fetched epic, but leaves taking it to the page that holds it', async () => {
    vi.mocked(api.getSeries).mockResolvedValue(chain)
    render(<Questlog initialKey="PRO-300" />)
    await screen.findByRole('heading', { name: 'Die Dornenkrone' })

    await userEvent.click(screen.getByRole('button', { name: /Der Ruf/ }))

    expect(await screen.findByRole('heading', { name: 'Der Ruf' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quest annehmen' })).toBeDisabled()
  })

  it('falls back to the first quest of the last page when the key is no epic either', async () => {
    vi.mocked(api.getSeries).mockRejectedValue(new Error('XYZ-9 is not an epic'))
    render(<Questlog initialKey="XYZ-9" />)

    expect(await screen.findByRole('heading', { name: 'Das Vorwort' })).toBeInTheDocument()
    expect(api.getSeries).toHaveBeenCalledWith('XYZ-9')
  })

  it('lets the fetched epic go when another page is opened', async () => {
    vi.mocked(api.getSeries).mockResolvedValue(chain)
    render(<Questlog initialKey="PRO-300" />)
    await screen.findByRole('heading', { name: 'Die Dornenkrone' })

    await userEvent.click(screen.getByRole('tab', { name: 'Chronik' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: /Der Ruf/ })).not.toBeInTheDocument())
  })
})

describe('Questlog map button', () => {
  it('lays the chart over the board instead of opening a window', async () => {
    const open = vi.spyOn(window, 'open')
    const getMap = vi.spyOn(boardApi, 'getMap').mockResolvedValue({ title: 'Seekarte', islands: [], routes: [], problems: [] })
    render(<Questlog />)
    await screen.findByText('Quests: 1/2')

    await userEvent.click(screen.getByRole('button', { name: /Karte zeigen/ }))

    expect(await screen.findByRole('dialog', { name: 'Seekarte' })).toBeInTheDocument()
    expect(open).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Karte einrollen' }))

    expect(screen.queryByRole('dialog', { name: 'Seekarte' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Questlog' })).toBeInTheDocument()
    open.mockRestore()
    getMap.mockRestore()
  })
})

describe('Questlog jumping to Jira', () => {
  it('links the open quest to its issue', async () => {
    render(<Questlog />)

    await screen.findByRole('heading', { name: 'Die Stunde der Abrechnung' })
    const link = screen.getByRole('link', { name: 'In Jira öffnen' })
    expect(link).toHaveAttribute('href', 'https://jira.test/browse/PRO-1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('title', 'PRO-1 in Jira öffnen')
  })
})
