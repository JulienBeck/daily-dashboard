import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api.js'
import MapPage from './MapPage.js'

const empty = { title: 'Seekarte', islands: [], routes: [], problems: [] }

afterEach(() => vi.restoreAllMocks())

describe('MapPage', () => {
  it('unrolls the configured chart', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    render(<MapPage />)
    expect(await screen.findByRole('img', { name: 'Seekarte' })).toBeInTheDocument()
  })

  it('says why the chart is missing', async () => {
    vi.spyOn(api, 'getMap').mockRejectedValue(new Error('502 Bad Gateway'))
    render(<MapPage />)
    expect(await screen.findByRole('status')).toHaveTextContent('502 Bad Gateway')
  })

  it('closes its own window', async () => {
    vi.spyOn(api, 'getMap').mockResolvedValue(empty)
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
    render(<MapPage />)
    await screen.findByRole('img', { name: 'Seekarte' })

    await userEvent.click(screen.getByRole('button'))

    expect(close).toHaveBeenCalled()
  })
})
