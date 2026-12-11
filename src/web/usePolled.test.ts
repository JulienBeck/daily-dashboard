import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { usePolled } from './usePolled.js'

describe('usePolled', () => {
  it('loads again on demand instead of waiting for the next interval', async () => {
    const load = vi.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b')
    const { result } = renderHook(() => usePolled(load, 600))

    await waitFor(() => expect(result.current.value).toBe('a'))
    await act(() => result.current.reload())

    expect(result.current.value).toBe('b')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('hands out the same reload on every render, so no caller restarts the polling', async () => {
    const load = vi.fn().mockResolvedValue('a')
    const { result, rerender } = renderHook(() => usePolled(load, 600))

    await waitFor(() => expect(result.current.value).toBe('a'))
    const first = result.current.reload
    rerender()

    expect(result.current.reload).toBe(first)
  })

  it('asks for fresh data on demand and for cached data while polling', async () => {
    const load = vi.fn().mockResolvedValue('a')
    const { result } = renderHook(() => usePolled(load, 600))

    await waitFor(() => expect(result.current.value).toBe('a'))
    expect(load).toHaveBeenLastCalledWith(false)

    await act(() => result.current.reload())
    expect(load).toHaveBeenLastCalledWith(true)
  })

  it('keeps the last good value when a reload fails', async () => {
    const load = vi.fn().mockResolvedValueOnce('a').mockRejectedValueOnce(new Error('weg'))
    const { result } = renderHook(() => usePolled(load, 600))

    await waitFor(() => expect(result.current.value).toBe('a'))
    await act(() => result.current.reload())

    expect(result.current.value).toBe('a')
    expect(result.current.error).toBe('weg')
  })

  it('forgets the old value at once when the scope changes, so another board never shows through', async () => {
    let finish: (value: string) => void = () => undefined
    const load = vi
      .fn()
      .mockResolvedValueOnce('old board')
      .mockImplementationOnce(() => new Promise<string>((resolve) => (finish = resolve)))
    const { result, rerender } = renderHook(({ board }) => usePolled(load, 600, board), { initialProps: { board: 1 } })
    await waitFor(() => expect(result.current.value).toBe('old board'))

    rerender({ board: 2 })

    expect(result.current).toMatchObject({ value: null, loading: true })
    expect(load).toHaveBeenCalledTimes(2)
    await act(async () => finish('new board'))
    expect(result.current.value).toBe('new board')
  })

  it('keeps its value when only the interval changes', async () => {
    const load = vi.fn().mockResolvedValue('a')
    const { result, rerender } = renderHook(({ seconds }) => usePolled(load, seconds), { initialProps: { seconds: 600 } })
    await waitFor(() => expect(result.current.value).toBe('a'))

    rerender({ seconds: 300 })

    expect(result.current.value).toBe('a')
  })
})
