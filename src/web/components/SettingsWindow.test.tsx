import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SettingsView } from '../../shared/settings.js'
import * as api from '../api.js'
import { SettingsWindow } from './SettingsWindow.js'

vi.mock('../api.js')

const view = (over: Partial<SettingsView> = {}): SettingsView => ({
  saved: false,
  canSave: true,
  canStoreTokens: true,
  tokens: { gitlab: false, jira: false },
  settings: {
    gitlab: { groups: ['acme/base', 'acme/ops'], exclude: [] },
    jira: { boardId: 11, jql: null, epicsBoardId: null, epicsJql: 'type = Epic', weekComponents: ['Woche 1'] },
    team: [{ name: 'Alice', gitlabUser: 'alice', self: false, email: 'alice@acme.test' }],
  },
  ...over,
})

beforeEach(() => {
  vi.resetAllMocks()
})

const open = async (value: SettingsView = view(), intro = false) => {
  vi.mocked(api.getSettings).mockResolvedValue(value)
  vi.mocked(api.saveSettings).mockResolvedValue(value)
  vi.mocked(api.resetSettings).mockResolvedValue(value)
  const handlers = { onClose: vi.fn(), onSaved: vi.fn() }
  render(<SettingsWindow intro={intro} {...handlers} />)
  await screen.findByDisplayValue('Alice')
  return handlers
}

const field = (name: RegExp) => screen.getByRole('textbox', { name })

describe('SettingsWindow', () => {
  it('shows the values in effect, ready to edit', async () => {
    await open()
    expect(field(/^Gruppen/)).toHaveValue('acme/base\nacme/ops')
    expect(field(/^Sprint- oder Kanban-Board/)).toHaveValue('11')
    expect(field(/^Oder Epic-Abfrage/)).toHaveValue('type = Epic')
    expect(screen.getByRole('textbox', { name: 'GitLab-Benutzer 1' })).toHaveValue('alice')
  })

  it('saves an added group, a new board and a new person, and keeps the tokens untouched', async () => {
    const { onSaved } = await open()
    fireEvent.change(field(/^Gruppen/), { target: { value: 'acme/base\n\n  acme/new ' } })
    fireEvent.change(field(/^Sprint- oder Kanban-Board/), { target: { value: ' 42 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Person hinzufügen' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name 2' }), { target: { value: 'Carla' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'ich 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(api.saveSettings).toHaveBeenCalledWith({
      settings: {
        gitlab: { groups: ['acme/base', 'acme/new'], exclude: [] },
        jira: { boardId: 42, jql: null, epicsBoardId: null, epicsJql: 'type = Epic', weekComponents: ['Woche 1'] },
        team: [
          { name: 'Alice', gitlabUser: 'alice', self: false, email: 'alice@acme.test' },
          { name: 'Carla', gitlabUser: null, self: true, email: null },
        ],
      },
      tokens: { gitlab: undefined, jira: undefined },
    })
  })

  it('wears the board look: red lacquer buttons and the slim scrollbar', async () => {
    await open(view({ saved: true }), true)
    for (const name of ['Speichern', 'Später', 'Auf Vorgabe zurücksetzen', 'Person hinzufügen']) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveClass('red-button')
      expect(button).not.toHaveClass('metal-button')
    }
    expect(field(/^Gruppen/).closest('form')).toHaveClass('scroller')
    expect(field(/^Gruppen/)).toHaveClass('scroller')
    expect(screen.getByRole('checkbox', { name: 'ich 1' })).toHaveClass('accent-[var(--accent)]')
  })

  it('lets only one person be "me"', async () => {
    await open(view({ settings: { ...view().settings, team: [{ ...view().settings.team[0]!, self: true }] } }))
    fireEvent.click(screen.getByRole('button', { name: 'Person hinzufügen' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'ich 2' }))
    expect(screen.getByRole('checkbox', { name: 'ich 1' })).not.toBeChecked()
  })

  it('drops a person from the team', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Alice entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalled())
    expect(vi.mocked(api.saveSettings).mock.calls[0]![0].settings.team).toEqual([])
  })

  it('refuses a board given as a link instead of a number, without sending anything', async () => {
    const { onSaved } = await open()
    fireEvent.change(field(/^Epic-Board/), { target: { value: 'rapidView=12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Epic-Board (Nummer): bitte nur die Nummer eintragen')
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('sends a new token, keeps a stored one when left empty, and drops one on request', async () => {
    await open(view({ tokens: { gitlab: true, jira: true } }))
    const tokens = document.querySelectorAll('input[type="password"]')
    expect(tokens[0]).toHaveAttribute('placeholder', 'hinterlegt — leer lassen behält ihn')
    fireEvent.click(screen.getByRole('checkbox', { name: 'GitLab-Token (read_api): entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalled())
    expect(vi.mocked(api.saveSettings).mock.calls[0]![0].tokens).toEqual({ gitlab: null, jira: undefined })
  })

  it('passes a typed token on, trimmed', async () => {
    await open()
    fireEvent.change(document.querySelectorAll('input[type="password"]')[1]!, { target: { value: ' jira-pat ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalled())
    expect(vi.mocked(api.saveSettings).mock.calls[0]![0].tokens).toEqual({ gitlab: undefined, jira: 'jira-pat' })
  })

  it('shows why saving failed and stays open', async () => {
    const { onSaved } = await open()
    vi.mocked(api.saveSettings).mockRejectedValue(new Error('Der Name „Bob“ steht doppelt im Team'))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('doppelt')
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeEnabled()
  })

  it('offers the reset only to someone who saved something', async () => {
    const { onSaved } = await open(view({ saved: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Auf Vorgabe zurücksetzen' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(api.resetSettings).toHaveBeenCalled()
  })

  it('has no reset for someone still on the defaults', async () => {
    await open()
    expect(screen.queryByRole('button', { name: 'Auf Vorgabe zurücksetzen' })).toBeNull()
  })

  it('welcomes a newcomer and lets them postpone', async () => {
    const { onClose } = await open(view(), true)
    expect(screen.getByText(/gespeichert wird nur für dich/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Später' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('stays read-only without a sign-in and offers no token fields', async () => {
    await open(view({ canSave: false, canStoreTokens: false }))
    expect(screen.getByText(/Speichern geht nur angemeldet/)).toBeInTheDocument()
    expect(field(/^Gruppen/)).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled()
    expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0)
  })

  it('says so when the server cannot keep tokens', async () => {
    await open(view({ canStoreTokens: false }))
    expect(screen.getByText(/SETTINGS_KEY fehlt/)).toBeInTheDocument()
    expect(document.querySelectorAll('input[type="password"]')[0]).toBeDisabled()
  })
})
