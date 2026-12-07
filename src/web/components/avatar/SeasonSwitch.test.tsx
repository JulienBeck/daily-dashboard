import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SeasonSwitch } from './SeasonSwitch.js'

const toggle = () => screen.getByRole('button', { name: /^Jahreszeit/ })
const group = () => screen.getByRole('group', { name: 'Jahreszeit der Stadt' })
const choices = () => screen.queryByRole('group', { name: 'Jahreszeit der Stadt' })

describe('SeasonSwitch', () => {
  it('shows only the pick until it is clicked', () => {
    render(<SeasonSwitch value="current" current="winter" onChange={() => undefined} />)

    expect(toggle()).toHaveTextContent('JahreszeitAktuell (Winter)')
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(choices()).not.toBeInTheDocument()
  })

  it('unfolds the season it is now and each of the four, the pick marked', () => {
    render(<SeasonSwitch value="summer" current="autumn" onChange={() => undefined} />)
    expect(toggle()).toHaveTextContent('JahreszeitSommer')

    fireEvent.click(toggle())

    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    expect(within(group()).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Aktuell (Herbst)',
      'Winter',
      'Frühling',
      'Sommer',
      'Herbst',
    ])
    expect(within(group()).getByRole('button', { name: 'Sommer' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(group()).getByRole('button', { name: 'Aktuell (Herbst)' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('hands on the pick and folds up again', () => {
    const onChange = vi.fn()
    render(<SeasonSwitch value="current" current="winter" onChange={onChange} />)

    fireEvent.click(toggle())
    fireEvent.click(within(group()).getByRole('button', { name: 'Frühling' }))

    expect(onChange).toHaveBeenCalledWith('spring')
    expect(choices()).not.toBeInTheDocument()
  })

  it('folds up on a second click, a click elsewhere and Escape, which the window behind never sees', () => {
    const windowKey = vi.fn()
    window.addEventListener('keydown', windowKey)
    render(<SeasonSwitch value="current" current="winter" onChange={() => undefined} />)

    fireEvent.click(toggle())
    fireEvent.click(toggle())
    expect(choices()).not.toBeInTheDocument()

    fireEvent.click(toggle())
    fireEvent.pointerDown(within(group()).getByRole('button', { name: 'Sommer' }))
    expect(choices()).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(choices()).not.toBeInTheDocument()

    fireEvent.click(toggle())
    fireEvent.keyDown(toggle(), { key: 'Escape' })
    expect(choices()).not.toBeInTheDocument()
    expect(windowKey).not.toHaveBeenCalled()
    window.removeEventListener('keydown', windowKey)
  })
})
