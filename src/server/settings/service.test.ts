import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseConfig } from '../config.js'
import type { Db } from '../db.js'
import { memoryDb } from '../rewards/memoryDb.js'
import { createSealer } from './sealer.js'
import { createSettings, scopeOf } from './service.js'

const base = parseConfig({
  gitlab: { baseUrl: 'https://gitlab.test', groups: ['acme/base'] },
  jira: { baseUrl: 'https://jira.test', boardId: 11 },
  team: [{ name: 'Alice', gitlabUser: 'alice', email: 'alice@acme.test' }],
})

const shared = { gitlab: 'shared-gitlab', jira: { token: 'shared-jira', email: 'bot@acme.test' } }
const sealer = createSealer('k'.repeat(40))

const mine = {
  gitlab: { groups: ['acme/team'], exclude: [] },
  jira: { boardId: 42, jql: null, epicsBoardId: 7, epicsJql: null, weekComponents: [] },
  team: [{ name: 'Carla', gitlabUser: 'carla', self: true, email: null }],
}

let db: Db

beforeAll(async () => {
  db = await memoryDb()
})

afterAll(() => db.close())

beforeEach(async () => {
  await db.query('delete from user_settings')
})

const service = (over: Partial<Parameters<typeof createSettings>[0]> = {}) =>
  createSettings({ db, sealer, base, gitlabToken: shared.gitlab, jira: shared.jira, warn: vi.fn(), ...over })

describe('settings service', () => {
  it('shows the file config to someone who saved nothing, and reads it with the shared tokens', async () => {
    const settings = service()
    const view = await settings.view('carla@acme.test')
    expect(view).toMatchObject({ saved: false, canSave: true, canStoreTokens: true, tokens: { gitlab: false, jira: false } })
    expect(view.settings.gitlab.groups).toEqual(['acme/base'])
    expect(view.settings.team[0]!.email).toBe('alice@acme.test')
    expect(await settings.contextFor('carla@acme.test')).toMatchObject({
      scope: '',
      config: base,
      gitlabToken: 'shared-gitlab',
      jira: shared.jira,
    })
  })

  it('serves the file config without a sign-in, without asking the database', async () => {
    const warn = vi.fn()
    const query = vi.spyOn(db, 'query')
    expect(await service({ warn }).contextFor(null)).toMatchObject({ scope: '', config: base })
    expect(query).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    query.mockRestore()
  })

  it('keeps the addresses of the file config from anyone who is not signed in', async () => {
    const view = await service().view(null)
    expect(view.canSave).toBe(false)
    expect(view.settings.team[0]!.email).toBeNull()
  })

  it('gives everyone their own board, and leaves the others on the file config', async () => {
    const settings = service()
    await settings.save('Carla@acme.test', { settings: mine })

    const carla = await settings.contextFor('carla@acme.test')
    expect(carla.scope).toBe(scopeOf('carla@acme.test'))
    expect(carla.config.gitlab.groups).toEqual(['acme/team'])
    expect(carla.config.jira.boardId).toBe(42)
    expect(carla.config.team.map((member) => member.name)).toEqual(['Carla'])
    expect(carla.gitlabToken).toBe('shared-gitlab')

    expect((await settings.contextFor('alice@acme.test')).config).toBe(base)
    expect((await service().view('carla@acme.test')).saved).toBe(true)
  })

  it('reads with the personal tokens, stored sealed and never handed back', async () => {
    const settings = service()
    const view = await settings.save('carla@acme.test', {
      settings: mine,
      tokens: { gitlab: 'glpat-carla', jira: 'jira-carla' },
    })
    expect(view.tokens).toEqual({ gitlab: true, jira: true })
    expect(JSON.stringify(view)).not.toContain('jira-carla')
    expect(JSON.stringify(view)).not.toContain('glpat')

    const { rows } = await db.query<{ gitlab_token: string; jira_token: string }>('select gitlab_token, jira_token from user_settings')
    expect(rows[0]!.gitlab_token).not.toContain('glpat-carla')

    expect(await settings.contextFor('carla@acme.test')).toMatchObject({
      gitlabToken: 'glpat-carla',
      jira: { token: 'jira-carla', email: 'carla@acme.test' },
    })
  })

  it('keeps a token when the field stays empty and drops it on request', async () => {
    const settings = service()
    await settings.save('carla@acme.test', { settings: mine, tokens: { gitlab: 'glpat-carla', jira: 'jira-carla' } })
    await settings.save('carla@acme.test', { settings: mine, tokens: { jira: null } })
    expect(await settings.contextFor('carla@acme.test')).toMatchObject({
      gitlabToken: 'glpat-carla',
      jira: shared.jira,
    })
  })

  it('resets the board to the file config but keeps the tokens', async () => {
    const settings = service()
    await settings.save('carla@acme.test', { settings: mine, tokens: { gitlab: 'glpat-carla' } })
    const view = await settings.reset('carla@acme.test')
    expect(view).toMatchObject({ saved: false, tokens: { gitlab: true } })
    const context = await settings.contextFor('carla@acme.test')
    expect(context.config).toBe(base)
    expect(context.gitlabToken).toBe('glpat-carla')
  })

  it('forgets the row entirely once nothing is left in it', async () => {
    const settings = service()
    await settings.save('carla@acme.test', { settings: mine })
    await settings.reset('carla@acme.test')
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
  })

  it('refuses a personal token without SETTINGS_KEY, but still saves the board', async () => {
    const settings = service({ sealer: null })
    expect((await settings.view('carla@acme.test')).canStoreTokens).toBe(false)
    await expect(settings.save('carla@acme.test', { settings: mine, tokens: { gitlab: 'glpat' } })).rejects.toThrow(
      'SETTINGS_KEY',
    )
    await settings.save('carla@acme.test', { settings: mine })
    expect((await settings.contextFor('carla@acme.test')).config.jira.boardId).toBe(42)
  })

  it('falls back to the shared token and says so when the key changed', async () => {
    await service().save('carla@acme.test', { settings: mine, tokens: { gitlab: 'glpat-carla' } })
    const warn = vi.fn()
    const context = await service({ sealer: createSealer('z'.repeat(40)), warn }).contextFor('carla@acme.test')
    expect(context.gitlabToken).toBe('shared-gitlab')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('SETTINGS_KEY geändert'))
  })

  it('does not store invalid input', async () => {
    const settings = service()
    await expect(settings.save('carla@acme.test', { settings: { jira: { boardId: 'abc' } } })).rejects.toThrow()
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
  })

  it('works without a database: everyone sees the file config and nothing can be saved', async () => {
    const settings = service({ db: null })
    expect((await settings.view('carla@acme.test')).canSave).toBe(false)
    expect((await settings.contextFor('carla@acme.test')).config).toBe(base)
    await expect(settings.save('carla@acme.test', { settings: mine })).rejects.toThrow('DATABASE_URL')
  })
})
