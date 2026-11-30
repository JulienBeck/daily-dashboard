import { describe, expect, it, vi } from 'vitest'
import { draftQuest, parseDraft, promptFor, scribeConfig, validateDraftInput } from './scribe.js'

const config = { apiKey: 'sk-test', baseUrl: 'https://llm.test/v1', model: 'mistral-medium-latest' }

const answering = (content: unknown, status = 200) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    void url
    void init
    return {
      ok: status < 400,
      status,
      text: async () => 'quota exceeded',
      json: async () => ({ choices: [{ message: { content } }] }),
    }
  })

describe('scribeConfig', () => {
  it('stays off without a key', () => {
    expect(scribeConfig({})).toBeNull()
    expect(scribeConfig({ LLM_API_KEY: '  ' })).toBeNull()
  })

  it('talks to Mistral unless told otherwise', () => {
    expect(scribeConfig({ LLM_API_KEY: 'k' })).toEqual({
      apiKey: 'k',
      baseUrl: 'https://api.mistral.ai/v1',
      model: 'mistral-medium-latest',
    })
  })

  it('takes another OpenAI-compatible endpoint and model', () => {
    expect(scribeConfig({ LLM_API_KEY: 'k', LLM_BASE_URL: 'https://llm.test/v1/', LLM_MODEL: 'gemini-2.5-flash' })).toEqual({
      apiKey: 'k',
      baseUrl: 'https://llm.test/v1',
      model: 'gemini-2.5-flash',
    })
  })
})

describe('validateDraftInput', () => {
  it('needs a title or a note', () => {
    expect(() => validateDraftInput({ title: ' ', brief: ' ' })).toThrow(/title or a few words/)
    expect(validateDraftInput({ brief: 'Suche kaputt' })).toEqual({ kind: 'story', title: '', brief: 'Suche kaputt', points: null })
  })

  it('refuses a note too long to send', () => {
    expect(() => validateDraftInput({ brief: 'x'.repeat(4001) })).toThrow(/4000/)
  })

  it('refuses a title Jira would refuse', () => {
    expect(() => validateDraftInput({ title: 'x'.repeat(256) })).toThrow(/255/)
  })

  it('refuses a kind it does not know', () => {
    expect(() => validateDraftInput({ kind: 'bug' as never, title: 'a' })).toThrow(/story or an epic/)
  })

  it('keeps a real estimate and drops a missing, zero or epic one', () => {
    expect(validateDraftInput({ title: 'a', points: 3 }).points).toBe(3)
    expect(validateDraftInput({ title: 'a', points: 0 }).points).toBeNull()
    expect(validateDraftInput({ kind: 'epic', title: 'a', points: 8 }).points).toBeNull()
  })
})

describe('promptFor', () => {
  const story = { kind: 'story' as const, title: 'Suche', brief: 'ElasticsearchException bei Umlauten', points: 3 }

  it('hands the note over verbatim, with title and estimate', () => {
    const { user } = promptFor(story, 'de')
    expect(user).toContain('Kind: story')
    expect(user).toContain('Working title: Suche')
    expect(user).toContain('Estimate: 3 story points')
    expect(user).toContain('<<<\nElasticsearchException bei Umlauten\n>>>')
  })

  it('asks for the story template in German', () => {
    const { system } = promptFor(story, 'de')
    expect(system).toContain('a story — a single quest')
    expect(system).toContain('h4. Aufgaben')
    expect(system).toContain('h4. Erfüllt, wenn')
    expect(system).not.toContain('h4. Etappen')
    expect(system).toContain('German and address the reader as "du"')
  })

  it('asks for the chain template for an epic', () => {
    const { system } = promptFor({ ...story, kind: 'epic', points: null }, 'de')
    expect(system).toContain('an epic — a quest chain')
    expect(system).toContain('h4. Etappen')
    expect(system).not.toContain('h4. Aufgaben')
  })

  it('switches template and language for English', () => {
    const { system } = promptFor(story, 'en')
    expect(system).toContain('h4. Done when')
    expect(system).toContain('Write in English.')
  })

  it('insists on technical accuracy and on inventing nothing', () => {
    const { system } = promptFor(story, 'de')
    expect(system).toContain('verbatim')
    expect(system).toContain('Invent nothing')
  })

  it('says so when there is neither title nor note', () => {
    expect(promptFor({ kind: 'story', title: '', brief: '', points: null }, 'de').user).toContain('Working title: (none)')
  })
})

describe('parseDraft', () => {
  it('reads the JSON answer', () => {
    expect(parseDraft('{"title":" Der Fluch ","description":"Text\\n\\nh4. Ziel"}')).toEqual({
      title: 'Der Fluch',
      description: 'Text\n\nh4. Ziel',
    })
  })

  it('tolerates a code fence around it', () => {
    expect(parseDraft('```json\n{"title":"T","description":"D"}\n```')).toEqual({ title: 'T', description: 'D' })
  })

  it('refuses prose and empty fields', () => {
    expect(() => parseDraft('Gern, hier ist deine Quest')).toThrow(/not a quest/)
    expect(() => parseDraft('{"title":"T","description":""}')).toThrow(/empty/)
    expect(() => parseDraft('{"title":"T"}')).toThrow(/empty/)
  })

  it('cuts a title Jira would refuse', () => {
    expect(parseDraft(JSON.stringify({ title: 'x'.repeat(300), description: 'D' })).title).toHaveLength(255)
  })
})

describe('draftQuest', () => {
  it('asks the chat endpoint for a JSON object with the key in the header', async () => {
    const fetchMock = answering('{"title":"Der Fluch","description":"Text"}')

    const draft = await draftQuest(config, { title: 'Suche', brief: 'kaputt', points: 2 }, 'de', { fetch: fetchMock as never })

    expect(draft).toEqual({ title: 'Der Fluch', description: 'Text' })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://llm.test/v1/chat/completions')
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer sk-test')
    const body = JSON.parse(String(init!.body))
    expect(body.model).toBe('mistral-medium-latest')
    expect(body.response_format).toEqual({ type: 'json_object' })
    expect(body.messages.map((message: { role: string }) => message.role)).toEqual(['system', 'user'])
    expect(init!.signal).toBeInstanceOf(AbortSignal)
  })

  it('checks the input before anything leaves the house', async () => {
    const fetchMock = answering('{}')
    await expect(draftQuest(config, { title: '', brief: '' }, 'de', { fetch: fetchMock as never })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('passes the provider complaint on without the key', async () => {
    const fetchMock = answering(null, 429)
    const failure = draftQuest(config, { title: 'Suche' }, 'de', { fetch: fetchMock as never })
    await expect(failure).rejects.toThrow('The scribe is unavailable (429: quota exceeded)')
    await expect(failure).rejects.not.toThrow(/sk-test/)
  })

  it('refuses an answer without text', async () => {
    const fetchMock = answering(null)
    await expect(draftQuest(config, { title: 'Suche' }, 'de', { fetch: fetchMock as never })).rejects.toThrow(/without any text/)
  })
})
