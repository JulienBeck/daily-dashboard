import { afterEach, describe, expect, it, vi } from 'vitest'
import { chooseBoard, getMergeRequests, getPipelines, moveIssue, setBody } from './api.js'

const ok = (body: unknown) =>
  vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(body) })

afterEach(() => {
  vi.unstubAllGlobals()
  chooseBoard(null)
})

const calledUrl = (fetch: ReturnType<typeof ok>) => String(fetch.mock.calls[0]![0])

describe('api', () => {
  it('asks the proxy for a fresh sweep when the reload button sets the flag', async () => {
    const fetch = ok({ data: [], stale: false })
    vi.stubGlobal('fetch', fetch)

    await getPipelines(true)

    expect(calledUrl(fetch)).toMatch(/\/api\/pipelines\?fresh=1$/)
  })

  it('leaves the cache alone on the ordinary poll', async () => {
    const fetch = ok({ data: [], stale: false })
    vi.stubGlobal('fetch', fetch)

    await getPipelines()

    expect(calledUrl(fetch)).toMatch(/\/api\/pipelines$/)
  })

  it('adds no flag to the endpoints that have no reload button', async () => {
    const fetch = ok({ data: [], stale: false })
    vi.stubGlobal('fetch', fetch)

    await getMergeRequests()

    expect(calledUrl(fetch)).toMatch(/\/api\/mrs$/)
  })

  it('names the chosen board on every read and write, and nothing before a choice', async () => {
    const fetch = ok({})
    vi.stubGlobal('fetch', fetch)

    await getMergeRequests()
    chooseBoard(7)
    await getPipelines()
    await moveIssue('KI-1', 'done')

    const headers = fetch.mock.calls.map((call) => (call[1] as { headers: Record<string, string> }).headers['x-dashboard-board'])
    expect(headers).toEqual([undefined, '7', '7'])
  })

  it('posts the chosen body to the body endpoint', async () => {
    const fetch = ok({ body: 'female', items: [] })
    vi.stubGlobal('fetch', fetch)

    await expect(setBody('female')).resolves.toEqual({ body: 'female', items: [] })

    expect(calledUrl(fetch)).toMatch(/\/api\/body$/)
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: JSON.stringify({ body: 'female' }) })
  })

  it('carries the proxy message into the thrown error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: () => Promise.resolve({ error: 'Kein persönlicher GitLab-Token — bitte in den Einstellungen hinterlegen' }),
      }),
    )

    await expect(getPipelines(true)).rejects.toThrow('Kein persönlicher GitLab-Token — bitte in den Einstellungen hinterlegen')
  })
})
