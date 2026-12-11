import { useCallback, useEffect, useRef, useState } from 'react'

export interface Polled<T> {
  value: T | null
  error: string | null
  loading: boolean
  reload: () => Promise<void>
}

export function usePolled<T>(load: (fresh: boolean) => Promise<T>, seconds: number, scope: unknown = null): Polled<T> {
  const [state, setState] = useState<Omit<Polled<T>, 'reload'>>({
    value: null,
    error: null,
    loading: true,
  })
  const run = useRef<(fresh: boolean) => Promise<void>>(() => Promise.resolve())
  const shown = useRef(scope)

  useEffect(() => {
    let cancelled = false
    if (shown.current !== scope) {
      shown.current = scope
      setState({ value: null, error: null, loading: true })
    }

    run.current = (fresh) =>
      load(fresh).then(
        (value) => {
          if (!cancelled) setState({ value, error: null, loading: false })
        },
        (error: unknown) => {
          if (!cancelled) {
            setState((previous) => ({
              value: previous.value,
              error: error instanceof Error ? error.message : String(error),
              loading: false,
            }))
          }
        },
      )

    void run.current(false)
    const timer = setInterval(() => void run.current(false), Math.max(5, seconds) * 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [load, seconds, scope])

  const reload = useCallback(() => run.current(true), [])

  return { ...state, reload }
}
