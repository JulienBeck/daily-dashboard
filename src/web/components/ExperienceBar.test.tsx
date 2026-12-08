import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExperienceBar, percent } from './ExperienceBar.js'
import { inLang } from '../inLang.js'

const none = { experience: 0, coins: { gold: 0, silver: 0, copper: 0 }, quests: 0 }

const bar = (experience: number, pending = none) => {
  const { container } = render(<ExperienceBar profile={{ experience, pending }} />)
  return {
    meter: screen.getByRole('meter'),
    gained: container.querySelector<HTMLElement>('[data-part="gained"]')!,
    waiting: container.querySelector<HTMLElement>('[data-part="pending"]'),
  }
}

describe('percent', () => {
  it('stays between zero and a hundred', () => {
    expect(percent(50, 200)).toBe(25)
    expect(percent(-5, 200)).toBe(0)
    expect(percent(500, 200)).toBe(100)
  })
})

describe('ExperienceBar', () => {
  it('fills as far as the player got into the current level', () => {
    const { meter, gained } = bar(1625)

    expect(meter).toHaveAccessibleName('Erfahrung, Stufe 2')
    expect(meter).toHaveAttribute('aria-valuetext', '625 von 1.250 XP')
    expect(gained.style.width).toBe('50%')
  })

  it('shows what the giver still has to hand out as a second, lighter part right after it', () => {
    const { gained, waiting } = bar(500, { experience: 250, coins: { gold: 0, silver: 47, copper: 0 }, quests: 1 })

    expect(gained.style.width).toBe('50%')
    expect(waiting!.style.left).toBe('50%')
    expect(waiting!.style.width).toBe('25%')
  })

  it('lets the pending part end at the bar, even when it would reach into the next level', () => {
    const { waiting } = bar(900, { ...none, experience: 5000, quests: 3 })

    expect(waiting!.style.width).toBe('10%')
  })

  it('draws no pending part when nothing waits', () => {
    expect(bar(500).waiting).toBeNull()
  })

  it('explains the bar in a tooltip, with the way to the next level', () => {
    const { meter } = bar(1625, { experience: 225, coins: { gold: 0, silver: 47, copper: 0 }, quests: 1 })

    fireEvent.focus(meter)

    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('625 / 1.250 (50 %)')
    expect(tip).toHaveTextContent('Stufe 2 · noch 625 XP bis Stufe 3')
    expect(tip).toHaveTextContent('Ausstehend: 225 XP · 47 aus 1 Quest')
    expect(meter).toHaveAttribute('aria-describedby', tip.id)
  })

  it('can be reached with the keyboard, so the tooltip is not mouse-only', () => {
    expect(bar(0).meter).toHaveAttribute('tabindex', '0')
  })
})

describe('ExperienceBar in English', () => {
  it('reads level, progress and pending rewards in English', () => {
    render(
      inLang(
        'en',
        <ExperienceBar profile={{ experience: 1625, pending: { experience: 1200, coins: { gold: 0, silver: 3, copper: 0 }, quests: 1 } }} />,
      ),
    )

    const meter = screen.getByRole('meter')
    expect(meter).toHaveAccessibleName('Experience, level 2')
    expect(meter).toHaveAttribute('aria-valuetext', '625 of 1,250 XP')
    fireEvent.focus(meter)
    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('Level 2 · 625 XP to level 3')
    expect(tip).toHaveTextContent('Pending: 1,200 XP · 3 from 1 quest')
    expect(screen.getByRole('img', { name: 'Silver' })).toBeInTheDocument()
  })
})
