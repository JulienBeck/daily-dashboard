import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SEASONS } from '../../shared/season.js'
import { inLang } from '../inLang.js'
import { SeasonHeader } from './SeasonHeader.js'

const [winter, spring] = SEASONS

interface Over {
  reminder?: boolean
  daysLeft?: number
  onDismiss?: () => void
  preview?: boolean
  onOpenProfile?: () => void
  inboxCount?: number
  onOpenInbox?: () => void
  onOpenEpic?: (key: string) => void
  onOpenSettings?: () => void
}

const header = (over: Over = {}, lang: 'de' | 'en' = 'de') =>
  render(
    inLang(lang, <SeasonHeader
      season={winter}
      next={spring}
      nextStart={new Date(2027, 2, 1)}
      daysLeft={over.daysLeft ?? 14}
      reminder={over.reminder ?? false}
      onDismiss={over.onDismiss ?? (() => undefined)}
      preview={over.preview ?? false}
      clock={new Date(2027, 1, 8, 9, 0)}
      themeName={null}
      epics={[{ key: 'KI-100', summary: 'Mandantenfähigkeit', status: 'Offen', lane: 'todo', colour: null, webUrl: 'https://jira.test/browse/KI-100' }]}
      epicsJql={null}
      epicsError={null}
      profile={null}
      profileError={null}
      onOpenProfile={over.onOpenProfile ?? (() => undefined)}
      inboxCount={over.inboxCount ?? 0}
      inboxError={null}
      onOpenInbox={over.onOpenInbox ?? (() => undefined)}
      onOpenEpic={over.onOpenEpic}
      onOpenSettings={over.onOpenSettings}
    />),
  )

describe('SeasonHeader controls', () => {
  it('sits the speaker and the settings next to the language switch', () => {
    const onOpenSettings = vi.fn()
    header({ onOpenSettings })
    const row = screen.getByRole('group', { name: 'Sprache' }).parentElement!
    expect(row).toContainElement(screen.getByRole('button', { name: 'Töne' }))
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen' }))
    expect(onOpenSettings).toHaveBeenCalled()
  })

  it('has no settings button where nobody can open them', () => {
    header()
    expect(screen.queryByRole('button', { name: 'Einstellungen' })).toBeNull()
  })
})

const warning = () => screen.queryByRole('button', { name: 'Nächstes Theme planen, heute ausblenden' })

describe('SeasonHeader in English', () => {
  it('says date, workdays, preview and warning in English', () => {
    header({ reminder: true, preview: true, daysLeft: 1 }, 'en')

    expect(screen.getByText('Monday 8 February')).toBeInTheDocument()
    expect(screen.getByText('1 workday left')).toBeInTheDocument()
    expect(screen.getByText('from 1 March')).toBeInTheDocument()
    expect(screen.getByText('Preview: Winter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan the next theme, hide for today' })).toHaveAttribute(
      'title',
      'Plan the next theme: Spring – click to hide the warning for today',
    )
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument()
  })

  it('counts several workdays in the plural', () => {
    header({}, 'en')

    expect(screen.getByText('14 workdays left')).toBeInTheDocument()
  })
})

describe('SeasonHeader', () => {
  it('shows the remaining workdays without a warning outside the lead time', () => {
    header()

    expect(screen.getByText('noch 14 Arbeitstage')).toBeInTheDocument()
    expect(warning()).not.toBeInTheDocument()
  })

  it('puts a warning sign next to the remaining workdays inside the lead time', () => {
    header({ reminder: true })

    expect(warning()).toBeInTheDocument()
    expect(screen.getByText('noch 14 Arbeitstage').parentElement).toHaveClass('text-warning')
  })

  it('names the next theme in the warning tooltip', () => {
    header({ reminder: true })

    expect(warning()).toHaveAttribute('title', expect.stringContaining('Frühling'))
  })

  it('dismisses the warning when the sign is clicked', () => {
    const onDismiss = vi.fn()
    header({ reminder: true, onDismiss })

    fireEvent.click(warning() as HTMLElement)

    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('uses the singular for a single workday', () => {
    header({ daysLeft: 1 })

    expect(screen.getByText('noch 1 Arbeitstag')).toBeInTheDocument()
  })

  it('shows no theme pictures, the frames carry the season', () => {
    header()

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('noch 14 Arbeitstage').closest('[title]')).toHaveAttribute(
      'title',
      'nächstes Theme: Frühling',
    )
  })

  it('counts the remaining workdays under the clock', () => {
    header()

    expect(screen.getByText('noch 14 Arbeitstage').closest('header > div')).toHaveTextContent('09:00')
  })

  it('marks a forced season as preview under the clock', () => {
    header({ preview: true })

    expect(screen.getByText('Vorschau: Winter')).toBeInTheDocument()
  })

  it('names no season next to the clock without a preview', () => {
    header()

    expect(screen.queryByText(/Vorschau/)).not.toBeInTheDocument()
  })

  it('opens the profile from the button in the top right corner', () => {
    const onOpenProfile = vi.fn()
    header({ onOpenProfile })

    fireEvent.click(screen.getByRole('button', { name: 'Profil' }))

    expect(onOpenProfile).toHaveBeenCalledOnce()
  })

  it('opens the inbox from the button next to the profile and shows what is new', () => {
    const onOpenInbox = vi.fn()
    header({ onOpenInbox, inboxCount: 2 })

    fireEvent.click(screen.getByRole('button', { name: 'Posteingang, 2 neu' }))

    expect(onOpenInbox).toHaveBeenCalledOnce()
  })
})

describe('SeasonHeader epics', () => {
  it('hands a click on an epic to the questlog', () => {
    const onOpenEpic = vi.fn()
    header({ onOpenEpic })

    fireEvent.click(screen.getByText('KI-100'))

    expect(onOpenEpic).toHaveBeenCalledWith('KI-100')
  })
})
