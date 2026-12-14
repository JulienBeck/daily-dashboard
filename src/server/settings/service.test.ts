import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FILE_BOARD } from '../../shared/settings.js'
import { parseConfig } from '../config.js'
import type { Db } from '../db.js'
import { memoryDb } from '../rewards/memoryDb.js'
import { createSealer } from './sealer.js'
import { storePerson } from './store.js'
import { boardScope, createSettings, NO_JIRA, userScope } from './service.js'

const base = parseConfig({
  boardName: 'KI',
  gitlab: { baseUrl: 'https://gitlab.test', groups: ['acme/base'] },
  jira: { baseUrl: 'https://jira.test', boardId: 11 },
  team: [
    { name: 'Alice', gitlabUser: true, email: 'alice@acme.test' },
    { name: 'Carla', gitlabUser: 'carla', email: 'carla@acme.test' },
  ],
})

const sealer = createSealer('k'.repeat(40))

const clm = {
  gitlab: { groups: ['acme/clm'], exclude: [] },
  jira: { boardId: 42, jql: null, epicsBoardId: 7, epicsJql: null, weekComponents: [] },
  team: [
    { name: 'Carla', gitlabUser: 'carla', email: 'carla@acme.test' },
    { name: 'Dora', gitlabUser: 'dora', email: null },
  ],
}

let db: Db

beforeAll(async () => {
  db = await memoryDb()
})

afterAll(() => db.close())

beforeEach(async () => {
  await db.query('delete from user_settings')
  await db.query('delete from user_board')
  await db.query('delete from board')
})

const service = (over: Partial<Parameters<typeof createSettings>[0]> = {}) =>
  createSettings({ db, sealer, base, warn: vi.fn(), ...over })

const createClm = async (settings = service(), email = 'carla@acme.test', links: number[] = [FILE_BOARD]) => {
  const view = await settings.save(email, { links, board: { id: null, name: 'CLM', settings: clm } })
  return view.boards.find((board) => board.name === 'CLM')!.id
}

describe('settings service', () => {
  it('shows the file board to someone in no team and reads nothing without personal tokens', async () => {
    const settings = service()
    const view = await settings.view('eve@acme.test')
    expect(view).toMatchObject({ canSave: true, canStoreTokens: true, tokens: { gitlab: false, jira: false }, quiet: false, linked: [], automatic: [] })
    expect(view.boards).toEqual([{ id: FILE_BOARD, name: 'KI', editable: false, users: 2, team: null }])
    expect(await settings.tabs('eve@acme.test')).toEqual([])
    expect(await settings.contextFor('eve@acme.test')).toMatchObject({
      scope: `${boardScope(FILE_BOARD)}${userScope('eve@acme.test')}`,
      board: { id: FILE_BOARD, name: 'KI' },
      config: { ...base, team: base.team },
      gitlabToken: '',
      jira: NO_JIRA,
    })
  })

  it('serves the file board without a sign-in, asking the database only once who hides their commits', async () => {
    const warn = vi.fn()
    const settings = service({ warn })
    const query = vi.spyOn(db, 'query')
    expect(await settings.contextFor(null, 5)).toMatchObject({ board: { id: FILE_BOARD }, config: base })
    await settings.contextFor(null)
    expect(query).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    query.mockRestore()
  })

  it('keeps the addresses of a board from anyone who is not signed in', async () => {
    const settings = service()
    const id = await createClm(settings)
    expect((await settings.board(null, FILE_BOARD)).settings.team.map((member) => member.email)).toEqual([null, null])
    expect((await settings.board(null, id)).settings.team[0]!.email).toBeNull()
    expect((await settings.board('dora@acme.test', id)).settings.team[0]!.email).toBe('carla@acme.test')
  })

  it('creates a shared board, links it after the existing tabs and lets someone else pick it', async () => {
    const settings = service()
    const id = await createClm(settings)

    const carla = await settings.view('carla@acme.test')
    expect(carla.linked).toEqual([FILE_BOARD, id])
    expect(await settings.tabs('carla@acme.test')).toEqual([
      { id: FILE_BOARD, name: 'KI' },
      { id, name: 'CLM' },
    ])

    await settings.save('dora@acme.test', { links: [id] })
    const dora = await settings.contextFor('dora@acme.test')
    expect(dora.board).toEqual({ id, name: 'CLM' })
    expect(dora.config.jira.boardId).toBe(42)
    expect(dora.config.gitlab.groups).toEqual(['acme/clm'])
    expect(dora.config.team.map((member) => member.name)).toEqual(['Carla', 'Dora'])
    expect(dora.scope).toBe(`${boardScope(id)}${userScope('dora@acme.test')}`)
    expect((await settings.view('dora@acme.test')).boards.find((board) => board.id === id)?.users).toBe(2)
  })

  it('switches to the requested board and falls back to the first tab when it is gone', async () => {
    const settings = service()
    const id = await createClm(settings)
    expect((await settings.contextFor('carla@acme.test', id)).board.id).toBe(id)
    expect((await settings.contextFor('carla@acme.test', FILE_BOARD)).board.id).toBe(FILE_BOARD)
    expect((await settings.contextFor('carla@acme.test', 999)).board.id).toBe(FILE_BOARD)
    expect((await settings.contextFor('carla@acme.test')).board.id).toBe(FILE_BOARD)
  })

  it('shows only a board that is among the tabs, whatever the browser asks for', async () => {
    const settings = service()
    const id = await createClm(settings)
    await settings.save('dora@acme.test', { links: [id] })
    await settings.save('carla@acme.test', { links: [FILE_BOARD] })
    expect((await settings.contextFor('dora@acme.test', FILE_BOARD)).board.id).toBe(id)
    expect((await settings.contextFor('carla@acme.test', id)).board.id).toBe(FILE_BOARD)
    expect((await settings.contextFor('eve@acme.test', id)).board.id).toBe(FILE_BOARD)
  })

  it('shows a board edit to everyone who has it as a tab', async () => {
    const settings = service()
    const id = await createClm(settings)
    await settings.save('dora@acme.test', { links: [id] })
    await settings.save('carla@acme.test', {
      links: [FILE_BOARD, id],
      board: { id, name: 'CLM-Team', settings: { ...clm, jira: { ...clm.jira, boardId: 43 } } },
    })
    const dora = await settings.contextFor('dora@acme.test')
    expect(dora.board.name).toBe('CLM-Team')
    expect(dora.config.jira.boardId).toBe(43)
  })

  it('keeps the tab order as given', async () => {
    const settings = service()
    const id = await createClm(settings)
    await settings.save('carla@acme.test', { links: [id, FILE_BOARD] })
    expect((await settings.view('carla@acme.test')).linked).toEqual([id, FILE_BOARD])
    expect((await settings.contextFor('carla@acme.test')).board.id).toBe(id)
    const { rows } = await db.query<{ board_id: string; position: number }>(
      'select board_id, position from user_board order by board_id',
    )
    expect(rows.map((row) => [Number(row.board_id), row.position])).toEqual([
      [FILE_BOARD, 1],
      [id, 0],
    ])
  })

  it('refuses to edit the file board, an unknown board and a name taken already', async () => {
    const settings = service()
    const id = await createClm(settings)
    const draft = (board: object) => settings.save('carla@acme.test', { links: [], board: { settings: clm, ...board } })
    await expect(draft({ id: FILE_BOARD, name: 'KI' })).rejects.toThrow('Konfiguration')
    await expect(draft({ id: 999, name: 'X' })).rejects.toThrow('Unbekanntes Board')
    await expect(draft({ id: null, name: 'clm' })).rejects.toThrow('„CLM“ gibt es schon')
    await expect(draft({ id: null, name: 'ki' })).rejects.toThrow('„KI“ gibt es schon')
    await expect(draft({ id, name: ' ' })).rejects.toThrow('Namen')
    await expect(settings.save('carla@acme.test', { links: [999] })).rejects.toThrow('Unbekanntes Board in den Reitern')
    expect((await settings.view('carla@acme.test')).linked).toEqual([FILE_BOARD, id])
  })

  it('deletes a board nobody else has as a tab, and refuses while someone does', async () => {
    const settings = service()
    const id = await createClm(settings)
    await settings.save('dora@acme.test', { links: [id] })
    await expect(settings.remove('carla@acme.test', id)).rejects.toThrow('1 weiteren')
    await settings.save('dora@acme.test', { links: [] })
    const view = await settings.remove('carla@acme.test', id)
    expect(view.boards.map((board) => board.id)).toEqual([FILE_BOARD])
    expect(view.linked).toEqual([FILE_BOARD])
    expect((await settings.contextFor('carla@acme.test', id)).board.id).toBe(FILE_BOARD)
    await expect(settings.remove('carla@acme.test', FILE_BOARD)).rejects.toThrow('Konfiguration')
  })

  it('reads with the personal tokens, stored sealed and never handed back, in a scope of its own', async () => {
    const settings = service()
    const id = await createClm(settings)
    const view = await settings.save('carla@acme.test', {
      links: [FILE_BOARD, id],
      tokens: { gitlab: 'glpat-carla', jira: 'jira-carla' },
    })
    expect(view.tokens).toEqual({ gitlab: true, jira: true })
    expect(JSON.stringify(view)).not.toContain('jira-carla')

    const { rows } = await db.query<{ gitlab_token: string }>('select gitlab_token from user_settings')
    expect(rows[0]!.gitlab_token).not.toContain('glpat-carla')

    const context = await settings.contextFor('carla@acme.test', id)
    expect(context).toMatchObject({
      scope: `${boardScope(id)}${userScope('carla@acme.test')}`,
      gitlabToken: 'glpat-carla',
      jira: { token: 'jira-carla', email: 'carla@acme.test' },
    })
  })

  it('counts as "me" whoever matches the viewer, and only when the viewer reads with an own GitLab token', async () => {
    const settings = service()
    const id = await createClm(settings)
    const self = async (board: number) =>
      (await settings.contextFor('carla@acme.test', board)).config.team.filter((member) => member.self).map((member) => member.name)

    expect(await self(FILE_BOARD)).toEqual(['Alice'])
    expect(await self(id)).toEqual([])

    await settings.save('carla@acme.test', { links: [FILE_BOARD, id], tokens: { gitlab: 'glpat-carla' } })
    expect(await self(FILE_BOARD)).toEqual(['Carla'])
    expect(await self(id)).toEqual(['Carla'])
  })

  it('keeps a token when the field stays empty and drops it on request', async () => {
    const settings = service()
    await settings.save('carla@acme.test', { links: [], tokens: { gitlab: 'glpat-carla', jira: 'jira-carla' } })
    await settings.save('carla@acme.test', { links: [], tokens: { jira: null } })
    expect(await settings.contextFor('carla@acme.test')).toMatchObject({ gitlabToken: 'glpat-carla', jira: NO_JIRA })
    await settings.save('carla@acme.test', { links: [], tokens: { gitlab: null } })
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
  })

  it('remembers per person that the settings should not open on load, apart from the tokens', async () => {
    const settings = service()
    expect((await settings.view('carla@acme.test')).quiet).toBe(false)
    await settings.save('carla@acme.test', { links: [], quiet: true, tokens: { gitlab: 'glpat-carla' } })
    await settings.save('carla@acme.test', { links: [], tokens: { gitlab: null } })
    expect((await service().view('carla@acme.test')).quiet).toBe(true)
    expect((await service().view('dora@acme.test')).quiet).toBe(false)
    await settings.save('carla@acme.test', { links: [], quiet: false })
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
    await expect(settings.save('carla@acme.test', { links: [], quiet: 'yes' })).rejects.toThrow('quiet')
  })

  it('keeps the personal preferences across devices, changing only what is sent', async () => {
    const settings = service()
    expect(await settings.prefsOf('carla@acme.test')).toEqual({ canSave: true, prefs: {}, quiet: false })
    await settings.savePrefs('carla@acme.test', { lang: 'en', sound: true, timerAsk: false })
    await settings.savePrefs('carla@acme.test', { backdrop: 'winter', sound: null, quiet: true })
    expect(await service().prefsOf('carla@acme.test')).toEqual({
      canSave: true,
      prefs: { lang: 'en', backdrop: 'winter', timerAsk: false },
      quiet: true,
    })
    expect(await service().prefsOf('dora@acme.test')).toMatchObject({ prefs: {} })
  })

  it('keeps the preferences when tokens or tabs are saved, and drops the row once nothing is left', async () => {
    const settings = service()
    await settings.savePrefs('carla@acme.test', { lang: 'de' })
    await settings.save('carla@acme.test', { links: [], tokens: { gitlab: 'glpat-carla' } })
    await settings.save('carla@acme.test', { links: [], tokens: { gitlab: null } })
    expect((await service().prefsOf('carla@acme.test')).prefs).toEqual({ lang: 'de' })
    await settings.savePrefs('carla@acme.test', { lang: null })
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
  })

  it('refuses unknown preferences and values, and has none for whoever is not signed in', async () => {
    const settings = service()
    await expect(settings.savePrefs('carla@acme.test', { theme: 'dark' })).rejects.toThrow('Unbekannte Vorliebe: theme')
    await expect(settings.savePrefs('carla@acme.test', { lang: 'fr' })).rejects.toThrow('lang')
    await expect(settings.savePrefs('carla@acme.test', { backdrop: 'monsoon' })).rejects.toThrow('backdrop')
    await expect(settings.savePrefs('carla@acme.test', { sound: 'on' })).rejects.toThrow('sound')
    await expect(settings.savePrefs('carla@acme.test', { timerAsk: 'no' })).rejects.toThrow('timerAsk')
    await expect(settings.savePrefs('carla@acme.test', { quiet: 1 })).rejects.toThrow('quiet')
    await expect(settings.savePrefs('carla@acme.test', [])).rejects.toThrow('Objekt')
    expect((await db.query('select 1 from user_settings')).rows).toHaveLength(0)
    expect(await settings.prefsOf(null)).toEqual({ canSave: false, prefs: {}, quiet: false })
    expect(await service({ db: null }).prefsOf('carla@acme.test')).toMatchObject({ canSave: false })
  })

  it('fetches no commits of whoever chose to hide them, on every board and for every viewer', async () => {
    const settings = service()
    const id = await createClm(settings)
    await settings.save('dora@acme.test', { links: [id] })
    const commits = async (viewer: string | null, board?: number) =>
      (await settings.contextFor(viewer, board)).config.team.map((member) => [member.name, member.gitlabUser, member.self])

    await settings.savePrefs('carla@acme.test', { hideCommits: true })
    expect(await commits('dora@acme.test')).toEqual([
      ['Carla', null, false],
      ['Dora', 'dora', false],
    ])
    expect(await commits(null)).toEqual([
      ['Alice', null, true],
      ['Carla', null, false],
    ])
    await settings.save('carla@acme.test', { links: [FILE_BOARD], tokens: { gitlab: 'glpat-carla' } })
    expect(await commits('carla@acme.test')).toContainEqual(['Carla', null, false])

    await settings.savePrefs('carla@acme.test', { hideCommits: null })
    expect(await commits('dora@acme.test')).toContainEqual(['Carla', 'carla', false])
  })

  it('shows the commits and says why when it cannot tell who hides them', async () => {
    const warn = vi.fn()
    const settings = service({ warn })
    await settings.savePrefs('carla@acme.test', { hideCommits: true })
    const query = vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('weg'))
    const team = (await service({ warn }).contextFor(null)).config.team
    query.mockRestore()
    expect(team.map((member) => member.gitlabUser)).toEqual([null, 'carla'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('weg'))
  })

  it('refuses a personal token without SETTINGS_KEY, but still saves the board', async () => {
    const settings = service({ sealer: null })
    expect((await settings.view('carla@acme.test')).canStoreTokens).toBe(false)
    await expect(settings.save('carla@acme.test', { links: [], tokens: { gitlab: 'glpat' } })).rejects.toThrow('SETTINGS_KEY')
    const id = await createClm(settings)
    expect((await settings.contextFor('carla@acme.test', id)).config.jira.boardId).toBe(42)
  })

  it('reads with no token at all and says so when the key changed', async () => {
    await service().save('carla@acme.test', { links: [], tokens: { gitlab: 'glpat-carla' } })
    const warn = vi.fn()
    const context = await service({ sealer: createSealer('z'.repeat(40)), warn }).contextFor('carla@acme.test')
    expect(context.gitlabToken).toBe('')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('SETTINGS_KEY geändert'))
  })

  it('stores nothing from invalid input', async () => {
    const settings = service()
    await expect(
      settings.save('carla@acme.test', { links: [], board: { id: null, name: 'X', settings: { jira: { boardId: 'abc' } } } }),
    ).rejects.toThrow()
    expect((await db.query('select 1 from board')).rows).toHaveLength(0)
  })

  it('works without a database: everyone sees the file board and nothing can be saved', async () => {
    const settings = service({ db: null })
    expect(await settings.view('carla@acme.test')).toMatchObject({ canSave: false, linked: [] })
    expect((await settings.contextFor('carla@acme.test')).config).toEqual(base)
    expect(await settings.tabs('carla@acme.test')).toEqual([])
    await expect(settings.save('carla@acme.test', { links: [] })).rejects.toThrow('DATABASE_URL')
  })

  describe('with a team from Jira', () => {
    const ai = {
      ...clm,
      jira: { ...clm.jira, team: 'ITSM-26486' },
      team: [{ name: 'Daniel', gitlabUser: 'ddietrich', email: 'd.dietrich' }],
    }
    let jiraTeam = [
      { name: 'Daniel Dietrich', email: 'D.Dietrich@acme.test' },
      { name: 'Saverio Mancuso', email: 'S.Mancuso@acme.test' },
    ] as { name: string; email: string | null }[] | null
    const withJira = () => service({ members: (team) => Promise.resolve(team === 'ITSM-26486' ? jiraTeam : null) })
    const createAi = async (settings: ReturnType<typeof service>) => {
      const view = await settings.save('carla@acme.test', { links: [], board: { id: null, name: 'AI', settings: ai } })
      return view.boards.find((board) => board.name === 'AI')!.id
    }

    const readers = ['carla', 'dora', 'eve', 'alice', 's.mancuso', 'd.dietrich'].map((name) => `${name}@acme.test`)

    beforeEach(async () => {
      jiraTeam = [
        { name: 'Daniel Dietrich', email: 'D.Dietrich@acme.test' },
        { name: 'Saverio Mancuso', email: 'S.Mancuso@acme.test' },
      ]
      for (const email of readers) {
        await storePerson(db, email, { gitlabToken: null, jiraToken: sealer.seal(`jira-${email}`, email), quiet: false, prefs: {} })
      }
    })

    it('asks Jira for a team only with the personal token of the viewer, and not at all without one', async () => {
      const asked: string[] = []
      const recording = () =>
        service({
          members: (team, jira) => {
            asked.push(jira.token)
            return Promise.resolve(team === 'ITSM-26486' ? jiraTeam : null)
          },
        })
      const id = await createAi(recording())
      await db.query('delete from user_settings where email = $1', ['carla@acme.test'])
      asked.length = 0

      const team = (await recording().contextFor('carla@acme.test', id)).config.team
      expect(team.map((member) => member.name)).toEqual(['Daniel'])
      expect(asked).toEqual([])

      expect(await recording().tabs('s.mancuso@acme.test')).toEqual([{ id, name: 'AI' }])
      expect(asked.length).toBeGreaterThan(0)
      expect(new Set(asked)).toEqual(new Set(['jira-s.mancuso@acme.test']))
    })

    it('gives every member the tab without any setup, and reads the team from Jira', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      expect(await settings.tabs('s.mancuso@acme.test')).toEqual([{ id, name: 'AI' }])
      expect(await settings.view('s.mancuso@acme.test')).toMatchObject({ linked: [id], automatic: [id] })
      const context = await settings.contextFor('s.mancuso@acme.test')
      expect(context.board.id).toBe(id)
      expect(context.config.team.map((member) => [member.name, member.gitlabUser])).toEqual([
        ['Daniel', 'ddietrich'],
        ['Saverio Mancuso', null],
      ])
      expect(await settings.tabs('eve@acme.test')).toEqual([])
    })

    it('counts the members as people on the board and will not delete it under them', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      expect((await settings.view('carla@acme.test')).boards.find((board) => board.id === id)?.users).toBe(3)
      await expect(settings.remove('carla@acme.test', id)).rejects.toThrow('2 weiteren')
    })

    it('hides a team tab on request and shows it again when it is added back', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      await settings.save('s.mancuso@acme.test', { links: [] })
      expect(await settings.tabs('s.mancuso@acme.test')).toEqual([])
      expect((await settings.view('carla@acme.test')).boards.find((board) => board.id === id)?.users).toBe(2)
      await settings.save('s.mancuso@acme.test', { links: [id] })
      expect(await settings.tabs('s.mancuso@acme.test')).toEqual([{ id, name: 'AI' }])
    })

    it('drops the tab of someone who left the team, but keeps one added by hand', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      await settings.save('s.mancuso@acme.test', { links: [FILE_BOARD, id] })
      await settings.save('d.dietrich@acme.test', { links: [id] })
      jiraTeam = []
      const fresh = withJira()
      expect(await fresh.tabs('s.mancuso@acme.test')).toEqual([{ id: FILE_BOARD, name: 'KI' }])
      expect(await fresh.tabs('d.dietrich@acme.test')).toEqual([{ id, name: 'AI' }])
    })

    it('stores the order of a team tab without pinning it', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      await settings.save('s.mancuso@acme.test', { links: [FILE_BOARD, id] })
      const { rows } = await db.query<{ board_id: string; manual: boolean; hidden: boolean }>(
        'select board_id, manual, hidden from user_board where email = $1 order by position',
        ['s.mancuso@acme.test'],
      )
      expect(rows.map((row) => [Number(row.board_id), row.manual, row.hidden])).toEqual([
        [FILE_BOARD, true, false],
        [id, false, false],
      ])
    })

    describe('and the teams of the viewer', () => {
      const teams: Record<string, { key: string; name: string }[]> = {
        'd.dietrich@acme.test': [
          { key: 'ITSM-26486', name: 'DEV nscale AI' },
          { key: 'ITSM-23439', name: 'AI' },
        ],
        'alice@acme.test': [{ key: 'ITSM-23439', name: 'AI' }],
      }
      const ofViewer = (over: Partial<Parameters<typeof createSettings>[0]> = {}) =>
        service({
          members: (team) => Promise.resolve(team === 'ITSM-26486' ? jiraTeam : null),
          teamsOf: (email) => Promise.resolve(teams[email] ?? []),
          ...over,
        })

      it('opens a board for every team the viewer is in, and shows those instead of the file board', async () => {
        const settings = ofViewer()
        const id = await createAi(settings)
        const tabs = await settings.tabs('d.dietrich@acme.test')
        expect(tabs.map((tab) => tab.name)).toEqual(['AI', 'AI (ITSM-23439)'])
        expect(tabs[0]!.id).toBe(id)
        const created = await settings.board('d.dietrich@acme.test', tabs[1]!.id)
        expect(created.settings).toEqual({
          gitlab: { groups: ['acme/base'], exclude: [] },
          jira: { boardId: null, jql: null, epicsBoardId: null, epicsJql: null, weekComponents: base.jira.weekComponents, team: 'ITSM-23439' },
          team: [],
        })
        expect(await settings.tabs('alice@acme.test')).toEqual([tabs[1]])
        expect((await settings.view('alice@acme.test')).boards).toHaveLength(3)
      })

      it('opens the board of any team from Jira to add it as a tab, once, and names the team on it', async () => {
        const settings = ofViewer({
          allTeams: () =>
            Promise.resolve([
              { key: 'ITSM-26486', name: 'DEV nscale AI' },
              { key: 'ITSM-24842', name: 'CONS ECM-SAP' },
            ]),
        })
        const ai = await createAi(settings)
        expect((await settings.boardOfTeam('eve@acme.test', 'ITSM-26486')).id).toBe(ai)
        const opened = await settings.boardOfTeam('eve@acme.test', 'ITSM-24842')
        expect(opened.boards.find((board) => board.id === opened.id)).toMatchObject({ name: 'CONS ECM-SAP', team: 'ITSM-24842' })
        expect((await settings.boardOfTeam('dora@acme.test', 'ITSM-24842')).id).toBe(opened.id)
        expect((await db.query('select 1 from board')).rows).toHaveLength(2)
        expect(await settings.tabs('eve@acme.test')).toEqual([])
        await expect(settings.boardOfTeam('eve@acme.test', 'ITSM-1')).rejects.toThrow('Unbekanntes Jira-Team: ITSM-1')
        await expect(service().boardOfTeam('eve@acme.test', 'ITSM-24842')).rejects.toThrow('Unbekanntes Jira-Team')
      })

      it('keeps the file board for whoever Jira knows in no team', async () => {
        const settings = ofViewer()
        expect(await settings.tabs('carla@acme.test')).toEqual([{ id: FILE_BOARD, name: 'KI' }])
        expect((await settings.view('carla@acme.test')).boards).toHaveLength(1)
      })

      it('lists the members of a team board with the GitLab users from the configuration, and nobody else', async () => {
        jiraTeam = [{ name: 'Carla Columbus', email: 'Carla@acme.test' }]
        const settings = ofViewer({ members: () => Promise.resolve(jiraTeam) })
        const [tab] = await settings.tabs('alice@acme.test')
        const context = await settings.contextFor('alice@acme.test', tab!.id)
        expect(context.config.team.map((member) => [member.name, member.gitlabUser])).toEqual([['Carla Columbus', 'carla']])
      })

      it('opens each board once, even when asked twice at the same time', async () => {
        const settings = ofViewer()
        await Promise.all([settings.tabs('alice@acme.test'), settings.view('alice@acme.test')])
        expect((await db.query('select 1 from board')).rows).toHaveLength(1)
      })

      it('falls back to the file board, and says why, while Jira cannot say who is in which team', async () => {
        const warn = vi.fn()
        await ofViewer().tabs('alice@acme.test')
        const settings = ofViewer({ teamsOf: () => Promise.reject(new Error('Jira 500')), warn })
        expect(await settings.tabs('alice@acme.test')).toEqual([{ id: FILE_BOARD, name: 'KI' }])
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Jira 500'))
      })
    })

    it('falls back to the team rows of the board while Jira cannot be read', async () => {
      const settings = withJira()
      const id = await createAi(settings)
      jiraTeam = null
      const fresh = withJira()
      expect((await fresh.contextFor('carla@acme.test', id)).config.team.map((member) => member.name)).toEqual(['Daniel'])
      expect(await fresh.tabs('s.mancuso@acme.test')).toEqual([])
    })
  })
})
