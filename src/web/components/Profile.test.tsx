import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import * as api from '../api.js'
import { inLang } from '../inLang.js'
import { createStage } from './avatar/scene.js'
import { initialsOf, ProfileButton, ProfileWindow } from './Profile.js'
import { Purse } from './Purse.js'

vi.mock('../api.js')
vi.mock('./avatar/scene.js', () => ({ createStage: vi.fn(() => new Promise(() => undefined)) }))

beforeEach(() => {
  vi.mocked(api.getEquipment).mockResolvedValue({ body: 'male', items: [{ id: 'wool-hood', equipped: true }] })
})

const profile = (over: Partial<ProfilePayload> = {}): ProfilePayload => ({
  name: 'Anna Berg',
  avatar: '/api/avatar?url=x',
  experience: 18450,
  coins: { gold: 12, silver: 37, copper: 40 },
  completed: 41,
  pending: { experience: 0, coins: { gold: 0, silver: 0, copper: 0 }, quests: 0 },
  quests: [
    {
      key: 'PRO-3990',
      title: 'Suche liefert bei Umlauten keine Treffer',
      difficulty: 'deadly',
      experience: 1650,
      coins: { gold: 0, silver: 94, copper: 0 },
      share: 1,
      resolved: '2026-11-17T10:00:00.000+0100',
      webUrl: 'https://jira.test/browse/PRO-3990',
    },
  ],
  ...over,
})

const windowWith = (value: ProfilePayload | null, error: string | null = null) => {
  const onClose = vi.fn()
  render(<ProfileWindow profile={value} error={error} onClose={onClose} />)
  return onClose
}

describe('Purse', () => {
  it('shows each coin with its amount and leaves out the empty ones', () => {
    const { container } = render(<Purse coins={{ gold: 0, silver: 1234, copper: 5 }} />)

    expect(screen.queryByRole('img', { name: 'Gold' })).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Silber' }).parentElement).toHaveTextContent('1.234')
    expect(screen.getByRole('img', { name: 'Kupfer' }).parentElement).toHaveTextContent('5')
    expect(container).toHaveTextContent(/^1\.2345$/)
  })

  it('still shows an empty purse as no copper', () => {
    render(<Purse coins={{ gold: 0, silver: 0, copper: 0 }} />)

    expect(screen.getAllByRole('img')).toHaveLength(1)
    expect(screen.getByRole('img', { name: 'Kupfer' }).parentElement).toHaveTextContent('0')
  })
})

describe('initialsOf', () => {
  it('takes the first letters of the first two names', () => {
    expect(initialsOf('anna maria berg')).toBe('AM')
    expect(initialsOf('a.berg')).toBe('AB')
  })
})

describe('ProfileButton', () => {
  it('shows the Jira picture and opens the profile', () => {
    const onOpen = vi.fn()
    const { container } = render(<ProfileButton profile={profile()} error={null} onOpen={onOpen} />)

    const button = screen.getByRole('button', { name: 'Profil von Anna Berg' })
    expect(container.querySelector('img')).toHaveAttribute('src', '/api/avatar?url=x')

    fireEvent.click(button)

    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('falls back to the initials without a picture', () => {
    render(<ProfileButton profile={profile({ avatar: null })} error={null} onOpen={() => undefined} />)

    expect(screen.getByRole('button', { name: 'Profil von Anna Berg' })).toHaveTextContent('AB')
  })

  it('stays clickable while the profile is missing and says why in the tooltip', () => {
    render(<ProfileButton profile={null} error="Jira 401" onOpen={() => undefined} />)

    const button = screen.getByRole('button', { name: 'Profil' })
    expect(button).toHaveTextContent('?')
    expect(button).toHaveAttribute('title', 'Profil: Jira 401')
  })
})

describe('ProfileWindow', () => {
  it('names level and finished quests under the name, without separate number blocks', () => {
    windowWith(profile())

    const dialog = screen.getByRole('dialog', { name: 'Profil' })
    expect(within(dialog).getByRole('heading', { name: 'Anna Berg' })).toBeInTheDocument()
    expect(within(dialog).getByText(/Stufe 10 · 41/)).toHaveTextContent('Stufe 10 · 41 Quests erledigt')
    expect(within(dialog).queryByText('Erfahrung')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Quests erledigt')).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Geldbeutel')).toHaveTextContent('123740')
  })

  it('shows the experience as a bar towards the next level', () => {
    windowWith(profile())

    const bar = screen.getByRole('meter', { name: 'Erfahrung, Stufe 10' })
    expect(bar).toHaveAttribute('aria-valuenow', '450')
    expect(bar).toHaveAttribute('aria-valuemax', '3250')
    expect(bar).toHaveTextContent('XP 450 / 3.250')
    expect(bar.closest('.col-span-2')).not.toBeNull()
  })

  it('leaves the finished quests to the inbox', () => {
    windowWith(profile())

    expect(screen.queryByText('Zuletzt erledigt')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Suche liefert bei Umlauten/ })).not.toBeInTheDocument()
  })

  it('keeps what the giver still has to distribute in the bar and its tooltip, not in a block of its own', () => {
    windowWith(profile({ pending: { experience: 225, coins: { gold: 0, silver: 47, copper: 0 }, quests: 2 } }))
    expect(screen.queryByText(/Ausstehend/)).not.toBeInTheDocument()

    fireEvent.mouseEnter(screen.getByRole('meter'))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Ausstehend: 225 XP · 47 aus 2 Quests')
  })

  it('says nothing about pending rewards when there are none', () => {
    windowWith(profile())

    fireEvent.mouseEnter(screen.getByRole('meter'))

    expect(screen.getByRole('tooltip')).not.toHaveTextContent('Ausstehend')
  })

  it('uses the singular for a single quest', () => {
    windowWith(profile({ completed: 1, quests: [] }))

    expect(screen.getByText(/Stufe 10 · 1/)).toHaveTextContent('Stufe 10 · 1 Quest erledigt')
  })

  it('keeps what the player owns but does not wear in the inventory', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'wool-hood', equipped: true },
        { id: 'iron-helm', equipped: false },
        { id: 'parrying-dagger', equipped: false },
      ],
    })
    windowWith(profile())

    const bag = screen.getByRole('region', { name: 'Inventar' })
    expect(await within(bag).findByRole('button', { name: 'Iron Helm anlegen' })).toBeInTheDocument()
    expect(within(bag).getByRole('button', { name: 'Parrying Dagger anlegen' })).toBeInTheDocument()
    expect(within(bag).queryByRole('button', { name: /Wool Hood/ })).not.toBeInTheDocument()
  })

  it('puts an item on from the inventory, and the slot shows it', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'wool-hood', equipped: true },
        { id: 'iron-helm', equipped: false },
      ],
    })
    vi.mocked(api.setEquipped).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'wool-hood', equipped: false },
        { id: 'iron-helm', equipped: true },
      ],
    })
    windowWith(profile())
    const bag = screen.getByRole('region', { name: 'Inventar' })

    fireEvent.click(await within(bag).findByRole('button', { name: 'Iron Helm anlegen' }))

    expect(await screen.findByRole('button', { name: 'Head: Iron Helm' })).toBeInTheDocument()
    expect(api.setEquipped).toHaveBeenCalledWith('iron-helm', true)
    expect(within(bag).getByRole('button', { name: 'Wool Hood anlegen' })).toBeInTheDocument()
  })

  it('shows the base stats of the level, with what the worn items add in green', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'iron-helm', equipped: true },
        { id: 'parrying-dagger', equipped: false },
      ],
    })
    windowWith(profile())

    const stats = screen.getByRole('region', { name: 'Attribute' })
    const row = (stat: string) => stats.querySelector(`[data-stat="${stat}"]`) as HTMLElement
    await waitFor(() => expect(row('intellect')).toHaveTextContent('Intellect19+1'))
    expect(within(row('intellect')).getByText('+1')).toHaveStyle({ color: '#4fbf4f' })
    expect(row('agility')).toHaveTextContent(/^Agility19$/)
    expect(row('spirit')).toHaveAttribute('title', 'Increases health and mana regeneration out of combat.')
  })

  it('leaves the stats out until the profile is there', () => {
    windowWith(null)

    expect(screen.queryByRole('region', { name: 'Attribute' })).not.toBeInTheDocument()
  })

  it('names item, quality and slot in the inventory tooltip', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'male', items: [{ id: 'iron-helm', equipped: false }] })
    windowWith(profile())

    fireEvent.mouseEnter(await screen.findByRole('button', { name: 'Iron Helm anlegen' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Iron HelmUncommon+1 IntellectHead · Klicken zum Anlegen')
  })

  it('shows an empty bag as three rows of empty slots when everything owned is worn', async () => {
    windowWith(profile())
    const bag = screen.getByRole('region', { name: 'Inventar' })

    await waitFor(() => expect(bag.querySelectorAll('[data-empty-slot]')).toHaveLength(24))
    expect(within(bag).queryAllByRole('button')).toHaveLength(0)
    expect(bag).toHaveTextContent('0 / 24')
  })

  it('fills the bag from the front and leaves the rest as empty slots', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'iron-helm', equipped: false },
        { id: 'parrying-dagger', equipped: false },
      ],
    })
    windowWith(profile())
    const bag = screen.getByRole('region', { name: 'Inventar' })

    await within(bag).findByRole('button', { name: 'Iron Helm anlegen' })
    const cells = [...bag.querySelectorAll('ul > li')]
    expect(cells).toHaveLength(24)
    expect(cells.slice(0, 2).every((cell) => !cell.hasAttribute('data-empty-slot'))).toBe(true)
    expect(cells.slice(2).every((cell) => cell.hasAttribute('data-empty-slot'))).toBe(true)
    expect(bag).toHaveTextContent('2 / 24')
  })

  it('keeps the purse small in the inventory, gold and silver beside each other', () => {
    windowWith(profile())

    const purse = screen.getByLabelText('Geldbeutel')
    expect(within(purse).getByRole('img', { name: 'Gold' }).className).toContain('size-2.5')
    expect(within(purse).getByRole('img', { name: 'Silber' })).toBeInTheDocument()
    expect(purse.closest('section')).toHaveAttribute('aria-label', 'Inventar')
  })

  it('says why the inventory is missing', async () => {
    vi.mocked(api.getEquipment).mockRejectedValue(new Error('DATABASE_URL ist nicht gesetzt'))
    windowWith(profile())

    expect(await screen.findByText('Inventar: DATABASE_URL ist nicht gesetzt')).toBeInTheDocument()
  })

  it('puts the player’s figure with its equipment next to the numbers', async () => {
    windowWith(profile())

    expect(await screen.findByRole('button', { name: 'Head: Wool Hood' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Spielfigur von Anna Berg' })).toBeInTheDocument()
  })

  it('says it is loading before the first answer', () => {
    windowWith(null)

    expect(screen.getByText('Profil wird geladen …')).toBeInTheDocument()
    expect(screen.queryByText('Erfahrung')).not.toBeInTheDocument()
  })

  it('shows why the profile is missing', () => {
    windowWith(null, 'Jira 401')

    expect(screen.getByText('Profil: Jira 401')).toBeInTheDocument()
  })

  it('closes with its corner button, escape and a click beside it, but not a click into it', () => {
    const onClose = windowWith(profile())

    fireEvent.click(screen.getByRole('heading', { name: 'Anna Berg' }))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Profil schließen' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('dialog').parentElement!)

    expect(onClose).toHaveBeenCalledTimes(3)
  })
})

describe('ProfileWindow layout', () => {
  it('spreads the figure’s stage behind the whole window, with the numbers in front of it', () => {
    windowWith(profile())

    const stage = screen.getByRole('img', { name: 'Spielfigur von Anna Berg' })
    expect(stage.parentElement!.className).toContain('absolute inset-0')
    expect(stage.parentElement!.parentElement).toBe(screen.getByRole('dialog'))
    expect(screen.getByRole('heading', { name: 'Anna Berg' }).closest('.relative')).not.toBeNull()
  })

  it('caps the row of both columns at the window height and keeps a row for the bar below', () => {
    windowWith(profile())

    expect(screen.getByRole('dialog').className).toContain('grid-rows-[minmax(0,1fr)_auto]')
  })

  it('puts the inventory at the bottom of its column', () => {
    windowWith(profile())

    expect(screen.getByRole('region', { name: 'Inventar' }).parentElement!.className).toContain('self-end')
  })

  it('gives the figure the left column to itself and hands it to the stage as the place to stand', async () => {
    windowWith(profile())

    await waitFor(() => expect(createStage).toHaveBeenCalled())
    const focus = vi.mocked(createStage).mock.calls.at(-1)![3] as HTMLElement
    expect(focus).toHaveAttribute('data-stage-focus')
    expect(focus.className).toContain('pointer-events-none')
    expect(focus.parentElement).toBe(screen.getByRole('dialog'))
    // no slot stands there; only the small, folded season switch sits in its top corner
    expect(within(focus).queryByRole('region', { name: 'Ausrüstung' })).toBeNull()
    expect(within(focus).getAllByRole('button')).toEqual([screen.getByRole('button', { name: /^Jahreszeit/ })])
  })

  it('puts the slots with the bag, where they never stand in front of the figure', () => {
    windowWith(profile())
    const sheet = screen.getByRole('region', { name: 'Ausrüstung' })

    expect(sheet.parentElement).toBe(screen.getByRole('region', { name: 'Inventar' }).parentElement)
    // the choice for a slot opens above the card, so nothing may clip it
    expect(sheet.parentElement!.className).not.toMatch(/overflow-|scroller/)
  })

  it('says where the figure stands that it is still loading', () => {
    windowWith(profile())

    const focus = document.querySelector('[data-stage-focus]') as HTMLElement
    expect(within(focus).getByText('Figur wird geladen …')).toBeInTheDocument()
    expect(screen.getAllByText('Figur wird geladen …')).toHaveLength(1)
  })

  it('lets the player pick the season of the city behind the figure, and remembers it', async () => {
    localStorage.clear()
    render(<ProfileWindow profile={profile()} error={null} season="winter" onClose={vi.fn()} />)
    await waitFor(() => expect(createStage).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.anything(), 'winter'))

    const toggle = screen.getByRole('button', { name: /^Jahreszeit/ })
    expect(document.querySelector('[data-stage-focus]')).toContainElement(toggle)
    fireEvent.click(toggle)
    fireEvent.click(within(screen.getByRole('group', { name: 'Jahreszeit der Stadt' })).getByRole('button', { name: 'Sommer' }))

    await waitFor(() => expect(createStage).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.anything(), 'summer'))
    expect(localStorage.getItem('profile-season')).toBe('summer')
    localStorage.clear()
  })

  it('says so when the 3D view is not available', async () => {
    vi.mocked(createStage).mockRejectedValueOnce(new Error('no WebGL'))
    windowWith(profile())

    const focus = document.querySelector('[data-stage-focus]') as HTMLElement
    expect(await within(focus).findByText('3D-Ansicht nicht verfügbar')).toBeInTheDocument()
  })
})

describe('ProfileWindow login', () => {
  it('says who is signed in and offers to sign out', () => {
    render(
      <ProfileWindow
        profile={profile()}
        error={null}
        viewer={{ email: 'j.beck@ceyoniq.com', name: 'Julien', member: 'Julien' }}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByText(/Angemeldet als/)).toHaveTextContent('Angemeldet als Julien · Abmelden')
    expect(screen.getByRole('link', { name: 'Abmelden' })).toHaveAttribute('href', '/oauth2/sign_out?rd=%2F')
  })

  it('marks a login that belongs to nobody in the team', () => {
    render(<ProfileWindow profile={profile()} error={null} viewer={{ email: 'g@x', name: 'gast', member: null }} onClose={vi.fn()} />)

    expect(screen.getByText(/Angemeldet als/)).toHaveTextContent('Angemeldet als gast (nicht im Team) · Abmelden')
  })

  it('shows no login line where there is no login, as in plain npm run dev', () => {
    windowWith(profile())

    expect(screen.queryByText(/Angemeldet als/)).not.toBeInTheDocument()
  })
})

describe('ProfileWindow in English', () => {
  it('writes level, quests, login, bag and stats in English', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'wool-hood', equipped: true },
        { id: 'iron-helm', equipped: false },
      ],
    })
    render(
      inLang(
        'en',
        <ProfileWindow
          profile={profile({ completed: 1041 })}
          error={null}
          viewer={{ email: 'g@x', name: 'gast', member: null }}
          onClose={vi.fn()}
        />,
      ),
    )

    expect(screen.getByText(/^Level/)).toHaveTextContent('Level 10 · 1,041 quests completed')
    expect(screen.getByText(/Signed in as/)).toHaveTextContent('Signed in as gast (not in the team) · Sign out')
    expect(screen.getByRole('img', { name: "Anna Berg's character" })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Attributes' })).toBeInTheDocument()

    const bag = screen.getByRole('region', { name: 'Inventory' })
    fireEvent.mouseEnter(await within(bag).findByRole('button', { name: 'Equip Iron Helm' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Iron HelmUncommon+1 IntellectHead · Click to equip')
    expect(within(bag).getByTitle('Slots in use')).toBeInTheDocument()
    expect(screen.getByLabelText('Purse')).toBeInTheDocument()
  })

  it('names the profile button and a profile that failed to load in English', () => {
    render(inLang('en', <ProfileButton profile={profile()} error={null} onOpen={vi.fn()} />))
    expect(screen.getByRole('button', { name: 'Profile of Anna Berg' })).toBeInTheDocument()

    render(inLang('en', <ProfileWindow profile={null} error="Jira down" onClose={vi.fn()} />))
    expect(screen.getByText('Profile: Jira down')).toBeInTheDocument()
  })
})
