import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api.js'
import MapOverlay from './MapOverlay.js'

const empty = { title: 'Seekarte', islands: [], routes: [], problems: [] }

afterEach(() => vi.restoreAllMocks())

const overlay = () => {
  const onClose = vi.fn()
  render(<MapOverlay lang="de" onClose={onClose} />)
  return onClose
}

describe('MapOverlay', () => {
  it('unrolls the configured chart as a modal over the board', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    overlay()

    expect(await screen.findByRole('img', { name: 'Seekarte' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Seekarte' })).toHaveAttribute('aria-modal', 'true')
  })

  it('frames the chart like the book, close button on the window corner', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    overlay()

    const chart = await screen.findByRole('img', { name: 'Seekarte' })
    const frame = chart.closest('.frame')
    expect(frame?.parentElement).toHaveClass('ql-root')
    expect(screen.getByRole('button', { name: 'Karte einrollen' }).parentElement).toBe(frame)
    expect(screen.getByRole('heading', { level: 1, name: 'Seekarte' }).closest('.frame')).toBe(frame)
  })

  it('says why the chart is missing', async () => {
    vi.spyOn(api, 'getMap').mockRejectedValue(new Error('502 Bad Gateway'))
    overlay()

    expect(await screen.findByRole('status')).toHaveTextContent('502 Bad Gateway')
  })

  it('closes with the lacquered button of the questlog', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    const onClose = overlay()
    await screen.findByRole('img', { name: 'Seekarte' })

    const close = screen.getByRole('button', { name: 'Karte einrollen' })
    expect(close).toHaveClass('btn', 'ql-close')
    expect(close.closest('.ql')).not.toBeNull()
    await userEvent.click(close)

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('takes escape for itself, so the questlog beneath stays open', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    const onClose = overlay()
    await screen.findByRole('img', { name: 'Seekarte' })
    const beneath = vi.fn()
    window.addEventListener('keydown', beneath)

    fireEvent.keyDown(window, { key: 'Escape' })
    window.removeEventListener('keydown', beneath)

    expect(onClose).toHaveBeenCalledOnce()
    expect(beneath).not.toHaveBeenCalled()
  })
})
