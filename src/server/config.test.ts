import { describe, expect, it } from 'vitest'
import { forBoard, parseConfig, readConfigText } from './config.js'

const present = { away: null, nextAway: null }

describe('parseConfig', () => {
  it('fills every section when given nothing', () => {
    const config = parseConfig({})
    expect(config.gitlab.groups).toEqual([])
    expect(config.gitlab.staleAfterDays).toBe(14)
    expect(config.jira.flavor).toBe('auto')
    expect(config.refreshSeconds).toBe(60)
    expect(config.cacheSeconds).toEqual({ gitlab: 60, jira: 120, calendar: 300 })
  })

  it('strips a trailing slash from both base urls', () => {
    const config = parseConfig({
      gitlab: { baseUrl: 'https://git.example.com///' },
      jira: { baseUrl: 'https://jira.example.com/' },
    })
    expect(config.gitlab.baseUrl).toBe('https://git.example.com')
    expect(config.jira.baseUrl).toBe('https://jira.example.com')
  })

  it('keeps the forceGood escape hatch empty unless asked', () => {
    expect(parseConfig({}).gitlab.forceGood).toEqual([])
    expect(parseConfig({ gitlab: { forceGood: ['manual'] } }).gitlab.forceGood).toEqual(['manual'])
  })

  it('defaults includeSubgroups to on but lets it be switched off', () => {
    expect(parseConfig({}).gitlab.includeSubgroups).toBe(true)
    expect(parseConfig({ gitlab: { includeSubgroups: false } }).gitlab.includeSubgroups).toBe(false)
  })

  it('keeps the epic query and caps how many are shown', () => {
    expect(parseConfig({}).jira.epicsJql).toBeNull()
    expect(parseConfig({}).jira.epicsLimit).toBe(4)
    const custom = parseConfig({ jira: { epicsJql: 'project = KI', epicsLimit: 3 } })
    expect(custom.jira.epicsJql).toBe('project = KI')
    expect(custom.jira.epicsLimit).toBe(3)
  })

  it('leaves every lane without a preferred status, so jira decides alone', () => {
    expect(parseConfig({}).jira.laneStatus).toEqual({ todo: [], doing: [], done: [] })
  })

  it('keeps the order of the preferred statuses, because the first one wins', () => {
    const config = parseConfig({ jira: { laneStatus: { doing: ['In Review', 'In Progress'] } } })
    expect(config.jira.laneStatus.doing).toEqual(['In Review', 'In Progress'])
    expect(config.jira.laneStatus.done).toEqual([])
  })

  it('keeps the mail address and leaves the picture to the proxy', () => {
    const config = parseConfig({ team: [{ name: 'Timo', email: 't.weber@example.com' }] })
    expect(config.team[0]!.email).toBe('t.weber@example.com')
    expect(config.team[0]!.avatar).toBeNull()
  })

  it('keeps the mail address out of what the browser gets', () => {
    const member = parseConfig({ team: [{ name: 'Timo', email: 't.weber@example.com' }] }).team[0]!
    expect(forBoard(member, null, present)).not.toHaveProperty('email')
  })

  it('hands the browser everything the board needs to draw a member', () => {
    const member = parseConfig({
      team: [{ name: 'Timo', away: 'Urlaub', gitlabUser: 'timo', email: 't@example.com' }],
    }).team[0]!
    expect(forBoard(member, '/api/avatar?url=x', present)).toEqual({
      name: 'Timo',
      initials: 'T',
      away: 'Urlaub',
      gitlabUser: 'timo',
      self: false,
      avatar: '/api/avatar?url=x',
      nextAway: null,
    })
  })

  it('lets a dated absence overrule the standing note', () => {
    const member = parseConfig({ team: [{ name: 'Timo', away: 'Elternzeit' }] }).team[0]!
    expect(forBoard(member, null, { away: 'Fortbildung', nextAway: null }).away).toBe('Fortbildung')
  })

  it('keeps the standing note on a day without a dated absence', () => {
    const member = parseConfig({ team: [{ name: 'Timo', away: 'Elternzeit' }] }).team[0]!
    expect(forBoard(member, null, present).away).toBe('Elternzeit')
  })

  it('passes the coming absence through to the browser', () => {
    const member = parseConfig({ team: [{ name: 'Timo' }] }).team[0]!
    const next = { label: 'Urlaub', from: '2026-11-03', to: '2026-11-04', inDays: 3 }
    expect(forBoard(member, null, { away: null, nextAway: next }).nextAway).toEqual(next)
  })

  it('reads the hand-written holiday list', () => {
    const config = parseConfig({
      absences: [{ member: 'Timo', from: '2026-10-20', to: '2026-10-24' }],
    })
    expect(config.absences).toEqual([
      { member: 'Timo', from: '2026-10-20', to: '2026-10-24', label: 'Urlaub' },
    ])
  })

  it('works without a holiday list at all', () => {
    expect(parseConfig({}).absences).toEqual([])
  })

  it('looks two weeks ahead unless told otherwise', () => {
    expect(parseConfig({}).theme.absenceLookaheadDays).toBe(14)
    expect(parseConfig({ theme: { absenceLookaheadDays: 5 } }).theme.absenceLookaheadDays).toBe(5)
  })

  it('takes the theme name from the config and treats a blank one as missing', () => {
    expect(parseConfig({ theme: { name: ' Winter: Mandanten ' } }).theme.name).toBe('Winter: Mandanten')
    expect(parseConfig({ theme: { name: '  ' } }).theme.name).toBeNull()
    expect(parseConfig({}).theme.name).toBeNull()
  })

  it('searches by name when no address is given', () => {
    expect(parseConfig({ team: [{ name: 'Timo' }] }).team[0]!.email).toBeNull()
    expect(parseConfig({ team: [{ name: 'Timo', email: '' }] }).team[0]!.email).toBeNull()
  })

  it('shows epics in progress by default, because that is the running theme', () => {
    expect(parseConfig({}).jira.epicsStatusCategories).toEqual(['indeterminate'])
  })

  it('lets the epic categories be widened', () => {
    const config = parseConfig({ jira: { epicsStatusCategories: ['indeterminate', 'new'] } })
    expect(config.jira.epicsStatusCategories).toEqual(['indeterminate', 'new'])
  })

  it('keeps the epic board id as a number', () => {
    expect(parseConfig({ jira: { epicsBoardId: '96' } }).jira.epicsBoardId).toBe(96)
    expect(parseConfig({}).jira.epicsBoardId).toBeNull()
  })

  it('rejects an unknown jira flavor instead of passing it through', () => {
    expect(parseConfig({ jira: { flavor: 'datacenter' } }).jira.flavor).toBe('auto')
    expect(parseConfig({ jira: { flavor: 'cloud' } }).jira.flavor).toBe('cloud')
  })

  it('derives initials from the name when none are given', () => {
    const config = parseConfig({ team: [{ name: 'Jan Beck' }, { name: 'A. Hartmann' }] })
    expect(config.team[0]!.initials).toBe('JB')
    expect(config.team[1]!.initials).toBe('AH')
  })

  it('keeps explicit initials', () => {
    expect(parseConfig({ team: [{ name: 'Jan Beck', initials: 'JAN' }] }).team[0]!.initials).toBe('JAN')
  })

  it('turns a missing absence into null, not undefined', () => {
    expect(parseConfig({ team: [{ name: 'Jan Beck' }] }).team[0]!.away).toBeNull()
  })

  it('keeps the gitlab user, so foreign commits can be fetched', () => {
    const config = parseConfig({ team: [{ name: 'Jan Beck', gitlabUser: 'j.beck' }] })
    expect(config.team[0]!.gitlabUser).toBe('j.beck')
    expect(config.team[0]!.self).toBe(false)
  })

  it('reads gitlabUser true as "that is me"', () => {
    const config = parseConfig({ team: [{ name: 'Jan Beck', gitlabUser: true }] })
    expect(config.team[0]!.self).toBe(true)
    expect(config.team[0]!.gitlabUser).toBeNull()
  })

  it('reads gitlabUser false as "no commits", not as "that is me"', () => {
    const config = parseConfig({ team: [{ name: 'Timo', gitlabUser: false }] })
    expect(config.team[0]!.self).toBe(false)
    expect(config.team[0]!.gitlabUser).toBeNull()
  })

  it('treats a missing gitlabUser the same as false', () => {
    const config = parseConfig({ team: [{ name: 'Timo' }] })
    expect(config.team[0]!.self).toBe(false)
    expect(config.team[0]!.gitlabUser).toBeNull()
  })

  it('ignores an empty username rather than querying /users//events', () => {
    expect(parseConfig({ team: [{ name: 'Timo', gitlabUser: '' }] }).team[0]!.gitlabUser).toBeNull()
  })

  it('looks back a day and a half unless told otherwise', () => {
    expect(parseConfig({}).activity).toEqual({
      hours: 36,
      perMember: 5,
      sinceLastWorkday: true,
    })
    expect(parseConfig({ activity: { hours: 72, perMember: 2 } }).activity).toEqual({
      hours: 72,
      perMember: 2,
      sinceLastWorkday: true,
    })
  })

  it('bridges the weekend unless it is switched off explicitly', () => {
    expect(parseConfig({ activity: { sinceLastWorkday: false } }).activity.sinceLastWorkday).toBe(
      false,
    )
    expect(parseConfig({ activity: {} }).activity.sinceLastWorkday).toBe(true)
  })

  it('keeps a configured board id as a number', () => {
    expect(parseConfig({ jira: { boardId: '42' } }).jira.boardId).toBe(42)
    expect(parseConfig({ jira: {} }).jira.boardId).toBeNull()
  })
})

describe('readConfigText', () => {
  const never = (path: string) => {
    throw new Error(`should not have read ${path}`)
  }

  it('prefers the inline config over every file', () => {
    const text = readConfigText({
      env: { DASHBOARD_CONFIG_JSON: '{"refreshSeconds":5}', DASHBOARD_CONFIG: './other.json' },
      read: never,
      exists: () => true,
    })
    expect(JSON.parse(text).refreshSeconds).toBe(5)
  })

  it('falls through a blank inline config to the file', () => {
    const text = readConfigText({
      env: { DASHBOARD_CONFIG_JSON: '   ' },
      read: (path) => `read:${path}`,
      exists: () => false,
    })
    expect(text).toBe('read:./dashboard.config.json')
  })

  it('reads the explicit path before any default', () => {
    const text = readConfigText({
      env: { DASHBOARD_CONFIG: '/config/dashboard.config.json' },
      read: (path) => `read:${path}`,
      exists: () => true,
    })
    expect(text).toBe('read:/config/dashboard.config.json')
  })

  it('takes the untracked local config when it exists', () => {
    const text = readConfigText({
      env: {},
      read: (path) => `read:${path}`,
      exists: (path) => path === './dashboard.config.local.json',
    })
    expect(text).toBe('read:./dashboard.config.local.json')
  })

  it('falls back to the shipped config when no local one exists', () => {
    const text = readConfigText({
      env: {},
      read: (path) => `read:${path}`,
      exists: () => false,
    })
    expect(text).toBe('read:./dashboard.config.json')
  })

  it('takes the questlog pages from their own section', () => {
    const config = parseConfig({
      questlog: { pages: [{ id: 'ki', title: 'KI', boardId: 7 }], refreshSeconds: 90 },
    })
    expect(config.questlog.pages).toEqual([
      { id: 'ki', title: 'KI', named: true, boardId: 7, jql: null, create: null, members: '*' },
    ])
    expect(config.questlog.refreshSeconds).toBe(90)
  })

  it('lets the questlog talk to the same jira as the board', () => {
    const config = parseConfig({
      jira: {
        baseUrl: 'https://jira.example.com/',
        flavor: 'cloud',
        storyPointsField: 'customfield_10002',
        doneStatusCategories: ['done', 'closed'],
      },
    })
    expect(config.questlog.jira).toMatchObject({
      baseUrl: 'https://jira.example.com',
      flavor: 'cloud',
      storyPointsField: 'customfield_10002',
      doneStatusCategories: ['done', 'closed'],
    })
  })

  it('lets the questlog override single jira fields', () => {
    const config = parseConfig({
      jira: { baseUrl: 'https://jira.example.com', storyPointsField: 'customfield_1' },
      questlog: { jira: { storyPointsField: 'customfield_2', maxQuests: 50 } },
    })
    expect(config.questlog.jira.baseUrl).toBe('https://jira.example.com')
    expect(config.questlog.jira.storyPointsField).toBe('customfield_2')
    expect(config.questlog.jira.maxQuests).toBe(50)
  })

  it('caches questlog pages as long as the board caches jira, unless told otherwise', () => {
    expect(parseConfig({ cacheSeconds: { jira: 45 } }).questlog.cacheSeconds.jira).toBe(45)
    expect(
      parseConfig({ cacheSeconds: { jira: 45 }, questlog: { cacheSeconds: { jira: 10 } } }).questlog
        .cacheSeconds.jira,
    ).toBe(10)
  })

  it('opens the book on the board sprint when no pages are configured, named after the board later', () => {
    const config = parseConfig({ jira: { boardId: 253 } })
    expect(config.questlog.pages).toEqual([
      { id: 'sprint', title: 'Seite 1', named: false, boardId: 253, jql: null, create: null, members: '*' },
    ])
  })

  it('takes the board query for that page when the board runs on free jql', () => {
    const config = parseConfig({ jira: { jql: 'project = KI AND sprint in openSprints()' } })
    expect(config.questlog.pages[0]).toMatchObject({
      boardId: null,
      jql: 'project = KI AND sprint in openSprints()',
    })
  })

  it('treats an empty page list like a missing one', () => {
    expect(parseConfig({ jira: { boardId: 7 }, questlog: { pages: [] } }).questlog.pages).toHaveLength(1)
  })

  it('leaves configured pages alone and adds no sprint page to them', () => {
    const config = parseConfig({
      jira: { boardId: 253 },
      questlog: { pages: [{ id: 'side', title: 'Sidequests', jql: 'labels = side' }] },
    })
    expect(config.questlog.pages.map((page) => page.id)).toEqual(['side'])
  })
})
