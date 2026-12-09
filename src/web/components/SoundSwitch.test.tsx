import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { inLang } from '../inLang.js'
import { STORED_SOUND, soundOn } from '../sound.js'
import { SoundSwitch } from './SoundSwitch.js'

afterEach(() => localStorage.clear())

describe('SoundSwitch', () => {
  it('starts muted for someone who never switched it on', () => {
    render(<SoundSwitch />)
    expect(screen.getByRole('button', { name: 'Töne' })).toHaveAttribute('aria-pressed', 'false')
    expect(soundOn()).toBe(false)
  })

  it('remembers in the browser that the sound is on, and forgets it when muted again', () => {
    render(<SoundSwitch />)
    const button = screen.getByRole('button', { name: 'Töne' })

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem(STORED_SOUND)).toBe('on')

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem(STORED_SOUND)).toBeNull()
  })

  it('comes back switched on after a reload', () => {
    localStorage.setItem(STORED_SOUND, 'on')
    render(inLang('en', <SoundSwitch />))
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'true')
  })
})
