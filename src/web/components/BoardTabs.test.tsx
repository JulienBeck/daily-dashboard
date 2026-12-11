import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { inLang } from '../inLang.js'
import { BoardTabs } from './BoardTabs.js'

const tabs = [
  { id: 0, name: 'KI' },
  { id: 5, name: 'CLM' },
]

describe('BoardTabs', () => {
  it('stays out of the way while there is only one board to show', () => {
    const { container, rerender } = render(<BoardTabs tabs={[tabs[0]!]} active={0} onPick={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<BoardTabs tabs={[]} active={null} onPick={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows one tab per board and marks the one on screen', () => {
    render(<BoardTabs tabs={tabs} active={5} onPick={vi.fn()} />)
    expect(screen.getByRole('tablist', { name: 'Team wechseln' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['KI', 'CLM'])
    expect(screen.getByRole('tab', { name: 'CLM' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'KI' })).toHaveAttribute('aria-selected', 'false')
  })

  it('switches on a click on another tab, and does nothing on the open one', () => {
    const onPick = vi.fn()
    render(<BoardTabs tabs={tabs} active={5} onPick={onPick} />)
    fireEvent.click(screen.getByRole('tab', { name: 'CLM' }))
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('tab', { name: 'KI' }))
    expect(onPick).toHaveBeenCalledWith(0)
  })

  it('names the bar in English', () => {
    render(inLang('en', <BoardTabs tabs={tabs} active={0} onPick={vi.fn()} />))
    expect(screen.getByRole('tablist', { name: 'Switch team' })).toBeInTheDocument()
  })
})
