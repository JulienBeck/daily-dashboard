import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Window } from './Window.js'
import { inLang } from '../inLang.js'

describe('Window', () => {
  it('closes with the red button on its corner, the same as the questlog’s', () => {
    const onClose = vi.fn()
    render(
      <Window label="Profil" onClose={onClose}>
        <p>Inhalt</p>
      </Window>,
    )

    const close = screen.getByRole('button', { name: 'Profil schließen' })
    expect(close).toHaveClass('red-button')
    expect(close).not.toHaveClass('metal-button')

    fireEvent.click(close)
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('Window as large as the questlog', () => {
  it('takes the questlog frame size only when asked to', () => {
    const { rerender } = render(<Window label="Post" onClose={vi.fn()} book><p>Inhalt</p></Window>)
    const dialog = screen.getByRole('dialog', { name: 'Post' })
    expect(dialog).toHaveClass('book-window')
    expect(dialog).not.toHaveClass('max-h-[90vh]')
    expect(dialog.parentElement).toHaveClass('book-overlay')

    rerender(<Window label="Post" onClose={vi.fn()}><p>Inhalt</p></Window>)
    expect(screen.getByRole('dialog', { name: 'Post' })).not.toHaveClass('book-window')
    expect(screen.getByRole('dialog', { name: 'Post' }).parentElement).not.toHaveClass('book-overlay')
  })
})

describe('Window in English', () => {
  it('names the close button in English', () => {
    render(inLang('en', <Window label="Profile" onClose={vi.fn()}><p>Content</p></Window>))

    expect(screen.getByRole('button', { name: 'Close Profile' })).toBeInTheDocument()
  })
})
