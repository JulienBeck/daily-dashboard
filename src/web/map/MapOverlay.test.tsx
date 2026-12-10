import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api.js'
import { rustle } from '../rustle.js'
import { forgetMap, knownMap } from './data.js'
import MapOverlay, { preload } from './MapOverlay.js'

vi.mock('../rustle.js')

const empty = { title: 'Seekarte', islands: [], routes: [], problems: [] }

afterEach(() => {
  vi.restoreAllMocks()
  forgetMap()
})

const overlay = () => {
  const onClose = vi.fn()
  render(<MapOverlay lang="de" onClose={onClose} />)
  return onClose
}

describe('MapOverlay', () => {
  it('crackles like parchment as it unrolls', () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    vi.mocked(rustle).mockClear()
    overlay()

    expect(rustle).toHaveBeenCalledExactlyOnceWith('parchment')
  })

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

  it('names chart and islands in the language of the board, the one given where the other is missing', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue({
      ...empty,
      titles: { de: 'Seekarte', en: 'Sea chart' },
      islands: [
        { id: 'llm', label: 'LLM-Anbieter', labels: { de: 'LLM-Anbieter', en: 'LLM providers' }, x: 0.2, y: 0.5, size: 1, ports: [] },
        { id: 'es', label: 'Elasticsearch', labels: { de: 'Elasticsearch' }, x: 0.8, y: 0.5, size: 1, ports: [] },
      ],
    })
    render(<MapOverlay lang="en" onClose={vi.fn()} />)

    expect(await screen.findByRole('img', { name: 'Sea chart' })).toBeInTheDocument()
    expect(screen.getByText('LLM providers')).toBeInTheDocument()
    expect(screen.getByText('Elasticsearch')).toBeInTheDocument()
    expect(screen.queryByText('LLM-Anbieter')).toBeNull()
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

  it('opens at once with a chart fetched ahead of time, asking only once for it', async () => {
    let answer: (map: typeof empty) => void = () => undefined
    const getMap = vi.spyOn(api, 'getMap').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    preload()
    preload()
    answer(empty)
    await vi.waitFor(() => expect(knownMap()).not.toBeNull())
    expect(getMap).toHaveBeenCalledOnce()

    overlay()

    expect(screen.getByRole('img', { name: 'Seekarte' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('keeps showing the chart it has when a fresh copy cannot be fetched', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValueOnce(empty).mockRejectedValueOnce(new Error('502 Bad Gateway'))
    preload()
    await vi.waitFor(() => expect(knownMap()).not.toBeNull())

    overlay()
    await vi.waitFor(() => expect(api.getMap).toHaveBeenCalledTimes(2))

    expect(screen.getByRole('img', { name: 'Seekarte' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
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
