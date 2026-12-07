import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../api.js'
import { prepareStage } from './scene.js'
import { useEquipment } from './useEquipment.js'
import { warmStage } from './warm.js'

vi.mock('../../api.js')
vi.mock('./scene.js', () => ({ prepareStage: vi.fn(() => Promise.resolve()) }))

let idle: (() => void) | null = null

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prepareStage).mockResolvedValue()
  idle = null
  vi.stubGlobal('WebGL2RenderingContext', class {})
  vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
    idle = callback
    return 1
  })
  vi.stubGlobal('cancelIdleCallback', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('warmStage', () => {
  it('builds the stage for the player’s body and the season once the page is idle', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'female', items: [] })

    warmStage('spring')
    expect(prepareStage).not.toHaveBeenCalled()
    idle!()

    await waitFor(() => expect(prepareStage).toHaveBeenCalledWith('/avatar/female.glb', 'spring'))
  })

  it('builds the season the player picked for the city instead, so the profile opens just as fast', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'male', items: [] })
    localStorage.setItem('profile-season', 'autumn')

    warmStage('winter')
    idle!()

    await waitFor(() => expect(prepareStage).toHaveBeenCalledWith('/avatar/male.glb', 'autumn'))
    localStorage.clear()
  })

  it('lets the profile start with the body it learned, instead of building a default first', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'female', items: [] })
    warmStage('winter')
    idle!()
    await waitFor(() => expect(prepareStage).toHaveBeenCalled())

    vi.mocked(api.getEquipment).mockReturnValue(new Promise(() => undefined))
    const { result } = renderHook(() => useEquipment())

    expect(result.current.body).toBe('female')
  })

  it('stays quiet when the equipment cannot be fetched', async () => {
    vi.mocked(api.getEquipment).mockRejectedValue(new Error('offline'))

    warmStage('winter')
    idle!()

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(prepareStage).not.toHaveBeenCalled()
  })

  it('does nothing once called off', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'male', items: [] })

    const stop = warmStage('winter')
    stop()

    expect(cancelIdleCallback).toHaveBeenCalledWith(1)
  })

  it('does nothing without WebGL 2', () => {
    vi.stubGlobal('WebGL2RenderingContext', undefined)

    warmStage('winter')

    expect(idle).toBeNull()
  })
})
