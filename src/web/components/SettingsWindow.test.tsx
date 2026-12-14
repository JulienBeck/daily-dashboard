import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardView, SettingsView } from '../../shared/settings.js'
import * as api from '../api.js'
import { offersIntro, SettingsWindow } from './SettingsWindow.js'

vi.mock('../api.js')

const fileBoard: BoardView = {
  id: 0,
  name: 'KI',
  editable: false,
  users: 1,
  team: null,
  settings: {
    gitlab: { groups: ['acme/base', 'acme/ops'], exclude: [] },
    jira: { boardId: 11, jql: null, epicsBoardId: null, epicsJql: 'type = Epic', weekComponents: ['Woche 1'], team: null },
    team: [{ name: 'Alice', gitlabUser: 'alice', email: 'alice@acme.test' }],
  },
}

const clm: BoardView = {
  id: 5,
  name: 'CLM',
  editable: true,
  users: 3,
  team: 'ITSM-26486',
  settings: {
    gitlab: { groups: ['acme/clm'], exclude: [] },
    jira: { boardId: 42, jql: null, epicsBoardId: null, epicsJql: null, weekComponents: [], team: 'ITSM-26486' },
    team: [{ name: 'Carla', gitlabUser: 'carla', email: 'carla@acme.test' }],
  },
}

const ops: BoardView = {
  ...clm,
  id: 6,
  name: 'Ops',
  users: 0,
  team: 'ITSM-30000',
  settings: { ...clm.settings, jira: { ...clm.settings.jira, team: 'ITSM-30000' } },
}

const personal: BoardView = { ...fileBoard, id: 7, name: 'carla', editable: true, users: 1 }

const summary = ({ id, name, editable, users, team }: BoardView) => ({ id, name, editable, users, team })

const view = (over: Partial<SettingsView> = {}): SettingsView => ({
  canSave: true,
  canStoreTokens: true,
  tokens: { gitlab: false, jira: false },
  quiet: false,
  boards: [fileBoard, clm, ops, personal].map(summary),
  linked: [0, 5],
  automatic: [],
  ...over,
})

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
})

const open = async ({
  value = view(),
  intro = false,
  active = 5 as number | null,
  shows = 'Carla',
}: { value?: SettingsView; intro?: boolean; active?: number | null; shows?: string } = {}) => {
  vi.mocked(api.getSettings).mockResolvedValue(value)
  vi.mocked(api.getBoardSettings).mockImplementation((id) =>
    Promise.resolve([fileBoard, clm, ops].find((board) => board.id === id)!),
  )
  vi.mocked(api.saveSettings).mockResolvedValue(value)
  vi.mocked(api.deleteBoard).mockResolvedValue(value)
  vi.mocked(api.getJiraTeams).mockResolvedValue([
    { key: 'ITSM-26486', name: 'DEV nscale AI' },
    { key: 'ITSM-23439', name: 'DEV Team Application Layer' },
  ])
  vi.mocked(api.getJiraTeamMembers).mockResolvedValue([
    { name: 'Carla', email: 'carla@acme.test' },
    { name: 'Saverio Mancuso', email: 'S.Mancuso@acme.test' },
  ])
  const handlers = { onClose: vi.fn(), onSaved: vi.fn() }
  render(<SettingsWindow intro={intro} active={active} {...handlers} />)
  await screen.findByDisplayValue(shows)
  return handlers
}

const field = (name: RegExp) => screen.getByRole('textbox', { name })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
const saved = async () => {
  await waitFor(() => expect(api.saveSettings).toHaveBeenCalled())
  return vi.mocked(api.saveSettings).mock.calls[0]![0]
}

describe('SettingsWindow', () => {
  it('opens the board on screen, ready to edit', async () => {
    await open()
    expect(api.getBoardSettings).toHaveBeenCalledWith(5)
    expect(field(/^Name des Boards/)).toHaveValue('CLM')
    expect(field(/^Gruppen/)).toHaveValue('acme/clm')
    expect(field(/^Sprint- oder Kanban-Board/)).toHaveValue('42')
    expect(screen.getByRole('textbox', { name: 'GitLab-Benutzer 1' })).toHaveValue('carla')
    expect(screen.getByText(/Änderungen sehen alle, die es als Reiter haben \(3 Personen\)/)).toBeInTheDocument()
  })

  it('starts on the first tab when no board was chosen yet', async () => {
    await open({ value: view({ linked: [6, 0] }), active: null, shows: 'Ops' })
    expect(api.getBoardSettings).toHaveBeenCalledWith(6)
  })

  it('saves an edited board for everyone, together with the tabs, and keeps the tokens untouched', async () => {
    const { onSaved } = await open()
    fireEvent.change(field(/^Gruppen/), { target: { value: 'acme/clm\n\n  acme/new ' } })
    fireEvent.change(field(/^Sprint- oder Kanban-Board/), { target: { value: ' 43 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Person hinzufügen' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name 2' }), { target: { value: 'Dora' } })
    save()

    expect(await saved()).toEqual({
      links: [0, 5],
      board: {
        id: 5,
        name: 'CLM',
        settings: {
          gitlab: { groups: ['acme/clm', 'acme/new'], exclude: [] },
          jira: { boardId: 43, jql: null, epicsBoardId: null, epicsJql: null, weekComponents: [], team: 'ITSM-26486' },
          team: [
            { name: 'Carla', gitlabUser: 'carla', email: 'carla@acme.test' },
            { name: 'Dora', gitlabUser: null, email: null },
          ],
        },
      },
      tokens: { gitlab: undefined, jira: undefined },
    })
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('leaves a board nobody touched alone, so a tab change cannot overwrite a colleague', async () => {
    await open()
    save()
    const update = await saved()
    expect(update.board).toBeUndefined()
  })

  it('adds and reorders tabs', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'CLM nach vorn' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Team hinzufügen' }), { target: { value: 'board:6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Als Reiter hinzufügen' }))
    await screen.findByDisplayValue('Ops')
    fireEvent.click(screen.getByRole('button', { name: 'KI nach hinten' }))
    expect(screen.getByRole('button', { name: 'Ops nach hinten' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'KI nach hinten' })).toBeDisabled()
    save()
    expect((await saved()).links).toEqual([5, 6, 0])
  })

  it('drops a tab', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'KI als Reiter entfernen' }))
    save()
    expect((await saved()).links).toEqual([5])
  })

  it('offers every team that is not a tab yet, and no board without a team', async () => {
    await open()
    const offered = [...screen.getByRole('combobox', { name: 'Team hinzufügen' }).querySelectorAll('option')]
      .map((option) => option.textContent)
      .filter(Boolean)
    expect(offered).toEqual(['DEV Team Application Layer', 'Ops · 0 Personen'])
  })

  it('opens the board of a team without one and adds it as a tab', async () => {
    await open()
    const opened = { ...ops, id: 8, name: 'DEV Team Application Layer', team: 'ITSM-23439' }
    vi.mocked(api.openTeamBoard).mockResolvedValue({ id: 8, boards: [...view().boards, summary(opened)] })
    vi.mocked(api.getBoardSettings).mockResolvedValue(opened)
    fireEvent.change(screen.getByRole('combobox', { name: 'Team hinzufügen' }), { target: { value: 'team:ITSM-23439' } })
    fireEvent.click(screen.getByRole('button', { name: 'Als Reiter hinzufügen' }))
    await screen.findByDisplayValue('DEV Team Application Layer')
    expect(api.openTeamBoard).toHaveBeenCalledWith('ITSM-23439')
    expect(screen.getByRole('button', { name: 'DEV Team Application Layer als Reiter entfernen' })).toBeEnabled()
    save()
    expect((await saved()).links).toEqual([0, 5, 8])
  })

  it('says why a team cannot be added, and adds nothing', async () => {
    await open()
    vi.mocked(api.openTeamBoard).mockRejectedValue(new Error('Unbekanntes Jira-Team: ITSM-23439'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Team hinzufügen' }), { target: { value: 'team:ITSM-23439' } })
    fireEvent.click(screen.getByRole('button', { name: 'Als Reiter hinzufügen' }))
    await screen.findByText('Unbekanntes Jira-Team: ITSM-23439')
    save()
    expect((await saved()).links).toEqual([0, 5])
  })

  it('switches the editor to another tab', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'KI bearbeiten' }))
    await screen.findByDisplayValue('KI')
    expect(field(/^Gruppen/)).toHaveValue('acme/base\nacme/ops')
  })

  it('creates a new board, which the server links as the last tab', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Neues Board anlegen' }))
    expect(field(/^Gruppen/)).toHaveValue('')
    fireEvent.change(field(/^Name des Boards/), { target: { value: 'Infra' } })
    fireEvent.change(field(/^Gruppen/), { target: { value: 'acme/infra' } })
    save()
    expect((await saved()).board).toMatchObject({ id: null, name: 'Infra', settings: { gitlab: { groups: ['acme/infra'] } } })
  })

  it('shows the file board read-only and takes it over as a new board on request', async () => {
    await open({ active: 0, shows: 'KI' })
    expect(screen.getByText(/nur lesbar/)).toBeInTheDocument()
    expect(field(/^Gruppen/)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Board löschen' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Als neues Board übernehmen' }))
    expect(field(/^Gruppen/)).toBeEnabled()
    expect(field(/^Name des Boards/)).toHaveValue('')
    fireEvent.change(field(/^Name des Boards/), { target: { value: 'KI-Team' } })
    save()
    expect((await saved()).board).toEqual({ id: null, name: 'KI-Team', settings: fileBoard.settings })
  })

  it('never sends the file board back', async () => {
    await open({ active: 0, shows: 'KI' })
    save()
    expect((await saved()).board).toBeUndefined()
  })

  it('deletes the board in the editor', async () => {
    const { onSaved } = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Board löschen' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(api.deleteBoard).toHaveBeenCalledWith(5)
  })

  it('shows why a board could not be deleted and stays open', async () => {
    const { onSaved } = await open()
    vi.mocked(api.deleteBoard).mockRejectedValue(new Error('Das Board steht noch bei 2 weiteren Personen als Reiter'))
    fireEvent.click(screen.getByRole('button', { name: 'Board löschen' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('2 weiteren Personen')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('wears the board look: red lacquer buttons and the slim scrollbar', async () => {
    await open({ intro: true })
    for (const name of ['Speichern', 'Später', 'Board löschen', 'Person hinzufügen', 'Neues Board anlegen']) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveClass('red-button')
      expect(button).not.toHaveClass('metal-button')
    }
    expect(field(/^Gruppen/).closest('form')).toHaveClass('scroller')
    expect(field(/^Gruppen/)).toHaveClass('scroller')
  })

  it('drops a person from the team', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Carla entfernen' }))
    save()
    expect((await saved()).board?.settings.team).toEqual([])
  })

  it('refuses a board given as a link instead of a number, without sending anything', async () => {
    const { onSaved } = await open()
    fireEvent.change(field(/^Epic-Board/), { target: { value: 'rapidView=12' } })
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('Epic-Board (Nummer): bitte nur die Nummer eintragen')
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('sends a new token, keeps a stored one when left empty, and drops one on request', async () => {
    await open({ value: view({ tokens: { gitlab: true, jira: true } }) })
    const tokens = document.querySelectorAll('input[type="password"]')
    expect(tokens[0]).toHaveAttribute('placeholder', 'hinterlegt — leer lassen behält ihn')
    fireEvent.click(screen.getByRole('checkbox', { name: 'GitLab-Token (read_api): entfernen' }))
    save()
    expect((await saved()).tokens).toEqual({ gitlab: null, jira: undefined })
  })

  it('passes a typed token on, trimmed', async () => {
    await open()
    fireEvent.change(document.querySelectorAll('input[type="password"]')[1]!, { target: { value: ' jira-pat ' } })
    save()
    expect((await saved()).tokens).toEqual({ gitlab: undefined, jira: 'jira-pat' })
  })

  it('shows why saving failed and stays open', async () => {
    const { onSaved } = await open()
    vi.mocked(api.saveSettings).mockRejectedValue(new Error('Ein Board „CLM“ gibt es schon'))
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent('gibt es schon')
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled()
  })

  it('welcomes a newcomer and lets them postpone', async () => {
    const { onClose } = await open({ value: view({ linked: [] }), intro: true, active: 0, shows: 'KI' })
    expect(screen.getByText(/ab zwei Boards wechselst du oben über Reiter/)).toBeInTheDocument()
    expect(screen.getByText(/Noch kein Reiter/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Später' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('stays read-only without a sign-in and offers neither tabs nor token fields', async () => {
    await open({ value: view({ canSave: false, canStoreTokens: false, linked: [] }), active: 0, shows: 'KI' })
    expect(screen.getByText(/Speichern geht nur angemeldet/)).toBeInTheDocument()
    expect(field(/^Gruppen/)).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
    expect(screen.queryByText('Deine Reiter')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Als neues Board übernehmen' })).toBeNull()
    expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0)
  })

  it('turns the timer question on load off for the person', async () => {
    await open()
    const box = screen.getByRole('checkbox', { name: /ob der Timer starten soll/ })
    expect(box).toBeChecked()
    fireEvent.click(box)
    save()
    await waitFor(() => expect(localStorage.getItem('dashboard-timer-ask')).toBe('off'))
  })

  it('keeps what is yours apart from what belongs to the board', async () => {
    await open()
    const personal = within(screen.getByRole('region', { name: 'Persönlich' }))
    const board = within(screen.getByRole('region', { name: 'Board' }))
    expect(personal.getByRole('checkbox', { name: /ob der Timer starten soll/ })).toBeInTheDocument()
    expect(personal.getByRole('checkbox', { name: /Meine Commits nicht zeigen/ })).toBeInTheDocument()
    expect(personal.getByRole('combobox', { name: 'Team hinzufügen' })).toBeInTheDocument()
    expect(personal.getByText(/^GitLab-Token/)).toBeInTheDocument()
    expect(board.getByRole('textbox', { name: /^Gruppen/ })).toBeInTheDocument()
    expect(board.queryByText(/^GitLab-Token/)).not.toBeInTheDocument()
    expect(personal.queryByRole('textbox', { name: /^Gruppen/ })).not.toBeInTheDocument()
  })

  it('shows the personal part only to whoever can save it', async () => {
    await open({ value: view({ canSave: false }) })
    expect(screen.queryByRole('region', { name: 'Persönlich' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Board' })).toBeInTheDocument()
  })

  it('hides the own commits for the person, and shows them again on request', async () => {
    await open()
    const box = screen.getByRole('checkbox', { name: /Meine Commits nicht zeigen/ })
    expect(box).not.toBeChecked()
    fireEvent.click(box)
    save()
    await waitFor(() => expect(localStorage.getItem('dashboard-hide-commits')).toBe('on'))
  })

  it('shows the own commits hidden and lets them be shown again', async () => {
    localStorage.setItem('dashboard-hide-commits', 'on')
    await open()
    const box = screen.getByRole('checkbox', { name: /Meine Commits nicht zeigen/ })
    expect(box).toBeChecked()
    fireEvent.click(box)
    save()
    await waitFor(() => expect(localStorage.getItem('dashboard-hide-commits')).toBeNull())
  })

  it('shows a timer question turned off and lets it be switched back on', async () => {
    localStorage.setItem('dashboard-timer-ask', 'off')
    await open()
    const box = screen.getByRole('checkbox', { name: /ob der Timer starten soll/ })
    expect(box).not.toBeChecked()
    fireEvent.click(box)
    save()
    await waitFor(() => expect(localStorage.getItem('dashboard-timer-ask')).toBeNull())
  })

  it('names the Jira team of the board and offers all teams to pick from', async () => {
    await open()
    expect(screen.getByRole('combobox', { name: /^Team aus Jira/ })).toHaveValue('ITSM-26486')
    expect(await screen.findByText('DEV nscale AI')).toBeInTheDocument()
    const offered = [...document.querySelectorAll('#jira-teams option')].map((option) => option.getAttribute('value'))
    expect(offered).toEqual(['ITSM-26486', 'ITSM-23439'])
  })

  it('saves a chosen Jira team with the board', async () => {
    await open()
    fireEvent.change(screen.getByRole('combobox', { name: /^Team aus Jira/ }), { target: { value: ' ITSM-23439 ' } })
    save()
    expect((await saved()).board?.settings.jira.team).toBe('ITSM-23439')
  })

  it('takes over the Jira members who are not in the list yet, ready for their GitLab user', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Mitglieder aus Jira übernehmen' }))
    expect(await screen.findByDisplayValue('Saverio Mancuso')).toBeInTheDocument()
    expect(api.getJiraTeamMembers).toHaveBeenCalledWith('ITSM-26486')
    save()
    expect((await saved()).board?.settings.team.map((member) => member.name)).toEqual(['Carla', 'Saverio Mancuso'])
  })

  it('offers no takeover while the board has no Jira team', async () => {
    await open({ active: 0, shows: 'KI' })
    expect(screen.queryByRole('button', { name: 'Mitglieder aus Jira übernehmen' })).toBeNull()
  })

  it('still works when the Jira teams cannot be listed', async () => {
    vi.mocked(api.getJiraTeams).mockRejectedValue(new Error('Kein persönlicher Jira-Token — bitte in den Einstellungen hinterlegen'))
    await open()
    expect(screen.getByRole('combobox', { name: /^Team aus Jira/ })).toHaveValue('ITSM-26486')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('marks the tabs that come from the Jira team', async () => {
    await open({ value: view({ automatic: [5] }) })
    const row = screen.getByRole('button', { name: 'CLM bearbeiten' }).closest('li')!
    expect(row).toHaveTextContent('aus deinem Jira-Team')
    const other = screen.getByRole('button', { name: 'KI bearbeiten' }).closest('li')!
    expect(other).not.toHaveTextContent('aus deinem Jira-Team')
  })

  it('says so when the server cannot keep tokens', async () => {
    await open({ value: view({ canStoreTokens: false }) })
    expect(screen.getByText(/SETTINGS_KEY fehlt/)).toBeInTheDocument()
    expect(document.querySelectorAll('input[type="password"]')[0]).toBeDisabled()
  })
})

describe('offersIntro', () => {
  it('opens the settings on load only for a signed-in person without tabs who did not switch it off', () => {
    expect(offersIntro(view({ linked: [] }))).toBe(true)
    expect(offersIntro(view({ linked: [] , quiet: true }))).toBe(false)
    expect(offersIntro(view({ linked: [5] }))).toBe(false)
    expect(offersIntro(view({ linked: [], canSave: false }))).toBe(false)
  })
})
