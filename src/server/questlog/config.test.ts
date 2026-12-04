import { describe, expect, it } from 'vitest'
import type { Viewer } from '../../shared/types.js'
import { pageById, pagesFor, parseConfig, parseCreate, parseMembers, parsePage } from './config.js'

describe('parseCreate', () => {
  it('needs a project key', () => {
    expect(parseCreate({ issueType: 'Task' })).toBeNull()
    expect(parseCreate(null)).toBeNull()
  })

  it('defaults the issue type to Task and the chain type to Epic', () => {
    expect(parseCreate({ project: 'PRO' })).toEqual({
      project: 'PRO',
      epicProject: 'PRO',
      issueType: 'Task',
      epicIssueType: 'Epic',
      labels: [],
    })
  })

  it('files epics in their own project when the board project has no epic type', () => {
    expect(parseCreate({ project: 'SQ', epicProject: ' PRO ' })).toMatchObject({ project: 'SQ', epicProject: 'PRO' })
  })

  it('takes a renamed epic type', () => {
    expect(parseCreate({ project: 'PRO', epicIssueType: 'Initiative' })?.epicIssueType).toBe('Initiative')
  })
})

describe('parsePage', () => {
  it('derives an id from the title', () => {
    expect(parsePage({ title: 'Team KI' }, 0).id).toBe('team-ki')
  })

  it('keeps an explicit id', () => {
    expect(parsePage({ id: 'ki', title: 'Team KI' }, 0).id).toBe('ki')
  })

  it('numbers a page without a title', () => {
    expect(parsePage({}, 2)).toMatchObject({ id: 'seite-3', title: 'Seite 3' })
  })

  it('leaves the name to the board unless a title is configured', () => {
    expect(parsePage({ boardId: 7 }, 0).named).toBe(false)
    expect(parsePage({ title: '  ' }, 0).named).toBe(false)
    expect(parsePage({ title: 'KI' }, 0).named).toBe(true)
  })
})

describe('parseConfig', () => {
  it('fills the defaults', () => {
    const config = parseConfig({})
    expect(config.jira.flavor).toBe('auto')
    expect(config.jira.doneStatusCategories).toEqual(['done'])
    expect(config.jira.maxQuests).toBe(100)
    expect(config.pages).toEqual([])
    expect(config.refreshSeconds).toBe(120)
  })

  it('strips a trailing slash from the Jira address', () => {
    expect(parseConfig({ jira: { baseUrl: 'https://jira.test//' } }).jira.baseUrl).toBe(
      'https://jira.test',
    )
  })

  it('rejects an unknown flavor', () => {
    expect(parseConfig({ jira: { flavor: 'onprem' } }).jira.flavor).toBe('auto')
    expect(parseConfig({ jira: { flavor: 'cloud' } }).jira.flavor).toBe('cloud')
  })
})

describe('pageById', () => {
  const config = parseConfig({ pages: [{ id: 'ki', title: 'KI' }] })

  it('finds a page and reports an unknown one', () => {
    expect(pageById(config, 'ki')?.title).toBe('KI')
    expect(pageById(config, 'nope')).toBeNull()
  })
})

describe('parseMembers', () => {
  it('opens a page to everyone when no members are named', () => {
    expect(parseMembers(undefined)).toBe('*')
    expect(parseMembers('*')).toBe('*')
    expect(parseMembers(['Timo', '*'])).toBe('*')
  })

  it('takes a list or a single name and drops blanks', () => {
    expect(parseMembers([' Timo ', '', 'j.beck@ceyoniq.test'])).toEqual(['Timo', 'j.beck@ceyoniq.test'])
    expect(parseMembers('Timo')).toEqual(['Timo'])
  })

  it('keeps an empty list closed instead of opening it to everyone', () => {
    expect(parseMembers([])).toEqual([])
  })
})

describe('pages per viewer', () => {
  const config = parseConfig({
    pages: [
      { id: 'ki', title: 'KI', boardId: 253, members: ['Julien', 'T.Krause@ceyoniq.test', 'saverio'] },
      { id: 'clm', title: 'CLM', boardId: 300, members: ['Daniel'] },
      { id: 'sidequests', title: 'Sidequests', jql: 'labels = sidequest', members: '*' },
    ],
  })
  const viewer = (over: Partial<Viewer>): Viewer => ({ email: 'nobody@ceyoniq.test', name: 'nobody', member: null, ...over })
  const ids = (who: Viewer | null) => pagesFor(config, who).map((page) => page.id)

  it('shows a team member the board assigned to their team name', () => {
    expect(ids(viewer({ email: 'j.beck@ceyoniq.test', name: 'Julien', member: 'Julien' }))).toEqual(['ki', 'sidequests'])
    expect(ids(viewer({ email: 'd.dietrich@ceyoniq.test', name: 'Daniel', member: 'Daniel' }))).toEqual(['clm', 'sidequests'])
  })

  it('matches the Keycloak mail address regardless of case', () => {
    expect(ids(viewer({ email: 't.krause@ceyoniq.test' }))).toEqual(['ki', 'sidequests'])
  })

  it('matches the Keycloak user name of someone outside the team list', () => {
    expect(ids(viewer({ name: 'Saverio' }))).toEqual(['ki', 'sidequests'])
  })

  it('leaves everyone else with the sidequests, never with an empty book', () => {
    expect(ids(viewer({}))).toEqual(['sidequests'])
  })

  it('shows only the open pages without a login', () => {
    expect(ids(null)).toEqual(['sidequests'])
  })

  it('refuses a config in which no page is open to everyone', () => {
    expect(() => parseConfig({ pages: [{ id: 'ki', title: 'KI', members: ['Julien'] }] })).toThrow('members "*"')
  })
})
