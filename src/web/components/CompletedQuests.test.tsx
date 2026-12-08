import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ProfileQuest } from '../../shared/questlog/types.js'
import { CompletedQuests } from './CompletedQuests.js'
import { inLang } from '../inLang.js'

const quest = (over: Partial<ProfileQuest> = {}): ProfileQuest => ({
  key: 'PRO-3990',
  title: 'Suche liefert bei Umlauten keine Treffer',
  difficulty: 'deadly',
  experience: 1650,
  coins: { gold: 0, silver: 94, copper: 0 },
  share: 1,
  resolved: '2026-11-17T10:00:00.000+0100',
  webUrl: 'https://jira.test/browse/PRO-3990',
  ...over,
})

describe('CompletedQuests', () => {
  it('lists the recent quests with a link to Jira and the day they were finished', () => {
    render(<CompletedQuests quests={[quest()]} />)

    const link = screen.getByRole('link', { name: /Suche liefert bei Umlauten/ })
    expect(link).toHaveAttribute('href', 'https://jira.test/browse/PRO-3990')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveTextContent('PRO-3990 · 17. Nov. 2026')
    expect(link).toHaveTextContent('1.650 XP')
    expect(link).toHaveStyle({ borderLeftColor: '#9e1b1b' })
  })

  it('shows the player’s part of a shared quest', () => {
    render(<CompletedQuests quests={[quest({ share: 0.5, experience: 825 })]} />)

    expect(screen.getByRole('link', { name: /Suche liefert/ })).toHaveTextContent('50 %825 XP')
  })

  it('shows no part for a quest that was the player’s alone', () => {
    render(<CompletedQuests quests={[quest()]} />)

    expect(screen.getByRole('link', { name: /Suche liefert/ })).not.toHaveTextContent('%')
  })

  it('has a word for none', () => {
    render(<CompletedQuests quests={[]} />)

    expect(screen.getByText('Noch keine Quest abgeschlossen.')).toBeInTheDocument()
  })

  it('says it is loading while the profile is not there yet', () => {
    render(<CompletedQuests quests={null} />)

    expect(screen.getByText('Profil wird geladen …')).toBeInTheDocument()
  })
})

describe('CompletedQuests in English', () => {
  it('names the list and writes day and number the English way', () => {
    render(inLang('en', <CompletedQuests quests={[quest()]} />))

    expect(screen.getByRole('region', { name: 'Recently completed' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Suche liefert/ })
    expect(link).toHaveTextContent('PRO-3990 · 17 Nov 2026')
    expect(link).toHaveTextContent('1,650 XP')
  })

  it('says so when nothing is done yet', () => {
    render(inLang('en', <CompletedQuests quests={[]} />))

    expect(screen.getByText('No quest completed yet.')).toBeInTheDocument()
  })
})
