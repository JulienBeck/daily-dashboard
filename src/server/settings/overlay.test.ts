import { describe, expect, it } from 'vitest'
import { parseConfig } from '../config.js'
import { applySettings, LIMITS, parseBoardName, parseLinks, parseSettings, parseToken, readAs, settingsOf, withMembers } from './overlay.js'

const base = parseConfig({
  gitlab: { baseUrl: 'https://gitlab.test', groups: ['acme/base'], exclude: ['acme/base/old*'], staleAfterDays: 7 },
  jira: { baseUrl: 'https://jira.test', boardId: 11, epicsBoardId: 12, weekComponents: ['W1'], laneStatus: { done: ['Done'] } },
  team: [
    { name: 'Alice', gitlabUser: true, email: 'alice@acme.test', away: 'Elternzeit' },
    { name: 'Bob', gitlabUser: 'bob' },
  ],
})

const input = {
  gitlab: { groups: [' acme/team ', '', 'acme/team', 'acme/other'], exclude: [] },
  jira: { boardId: '42', jql: '  ', epicsBoardId: null, epicsJql: 'type = Epic', weekComponents: ['Woche 1'] },
  team: [
    { name: ' Carla ', gitlabUser: 'carla', self: true, email: 'carla@acme.test' },
    { name: 'Alice', gitlabUser: '', email: null },
  ],
}

describe('parseSettings', () => {
  it('trims, drops empty entries and duplicates, reads board numbers given as text', () => {
    expect(parseSettings(input)).toEqual({
      gitlab: { groups: ['acme/team', 'acme/other'], exclude: [] },
      jira: { boardId: 42, jql: null, epicsBoardId: null, epicsJql: 'type = Epic', weekComponents: ['Woche 1'], team: null },
      team: [
        { name: 'Carla', gitlabUser: 'carla', email: 'carla@acme.test' },
        { name: 'Alice', gitlabUser: null, email: null },
      ],
    })
  })

  it('refuses a board number that is not a positive whole number', () => {
    for (const boardId of ['12a', -3, 1.5, 0, true]) {
      expect(() => parseSettings({ jira: { boardId } })).toThrow('positive ganze Zahl')
    }
  })

  it('refuses a member without a name and a name twice', () => {
    expect(() => parseSettings({ team: [{ name: ' ' }] })).toThrow('Namen')
    expect(() => parseSettings({ team: [{ name: 'Bob' }, { name: 'bob' }] })).toThrow('„Bob“ steht doppelt')
  })

  it('refuses oversized input instead of storing it', () => {
    expect(() => parseSettings({ jira: { jql: 'x'.repeat(LIMITS.jql + 1) } })).toThrow(String(LIMITS.jql))
    expect(() => parseSettings({ gitlab: { groups: Array.from({ length: LIMITS.list + 1 }, (_, i) => `g${i}`) } })).toThrow(
      String(LIMITS.list),
    )
    expect(() => parseSettings({ team: Array.from({ length: LIMITS.team + 1 }, (_, i) => ({ name: `p${i}` })) })).toThrow(
      String(LIMITS.team),
    )
    expect(() => parseSettings({ team: 'Alice' })).toThrow('Liste')
  })
})

describe('the Jira team of a board', () => {
  it('takes an object key and refuses anything else', () => {
    expect(parseSettings({ jira: { team: ' ITSM-26486 ' } }).jira.team).toBe('ITSM-26486')
    expect(parseSettings({ jira: { team: '' } }).jira.team).toBeNull()
    expect(() => parseSettings({ jira: { team: 'DEV nscale AI' } })).toThrow('kein Schlüssel wie ITSM-26486')
  })

  it('belongs to the board alone, so a board without one does not inherit the file team', () => {
    const file = parseConfig({ jira: { team: 'ITSM-1' } })
    expect(file.jira.team).toBe('ITSM-1')
    expect(applySettings(file, parseSettings({})).jira.team).toBeNull()
    expect(applySettings(file, { ...parseSettings({}), jira: { ...parseSettings({}).jira, team: undefined as never } }).jira.team).toBeNull()
  })
})

describe('withMembers', () => {
  const team = parseConfig({
    team: [
      { name: 'Daniel', gitlabUser: 'ddietrich', email: 'd.dietrich' },
      { name: 'Julien Beck', gitlabUser: 'jbeck' },
      { name: 'Gast', gitlabUser: 'gast', email: 'gast@acme.test' },
    ],
  }).team

  it('takes the members from Jira and the GitLab user from the matching row, by address or by name', () => {
    const merged = withMembers(team, [
      { name: 'Saverio Mancuso', email: 'S.Mancuso@acme.test' },
      { name: 'Daniel Dietrich', email: 'D.Dietrich@acme.test' },
      { name: 'julien beck', email: null },
    ])
    expect(merged.map((member) => [member.name, member.gitlabUser, member.email])).toEqual([
      ['Saverio Mancuso', null, 'S.Mancuso@acme.test'],
      ['Daniel', 'ddietrich', 'D.Dietrich@acme.test'],
      ['Julien Beck', 'jbeck', null],
      ['Gast', 'gast', 'gast@acme.test'],
    ])
    expect(merged[0]!.initials).toBe('SM')
  })

  it('borrows GitLab user and absence of a member from the directory, without adding anyone from it', () => {
    const directory = parseConfig({
      team: [
        { name: 'Saverio', gitlabUser: 'smancuso', email: 's.mancuso@acme.test', away: 'Urlaub' },
        { name: 'Christian', gitlabUser: 'chris', email: 'c@acme.test' },
      ],
    }).team
    const merged = withMembers([], [{ name: 'Saverio Mancuso', email: 'S.Mancuso@acme.test' }], directory)
    expect(merged.map((member) => [member.name, member.gitlabUser, member.away, member.email])).toEqual([
      ['Saverio Mancuso', 'smancuso', 'Urlaub', 'S.Mancuso@acme.test'],
    ])
  })

  it('lets the owner of the shared GitLab token keep reading their own commits on a team from Jira', () => {
    const directory = parseConfig({ team: [{ name: 'Julien Beck', gitlabUser: true, email: 'j.beck@acme.test' }] }).team
    const merged = withMembers([], [{ name: 'Julien Beck', email: 'J.Beck@acme.test' }, { name: 'Eve', email: null }], directory)
    expect(merged.map((member) => [member.name, member.self])).toEqual([
      ['Julien Beck', true],
      ['Eve', false],
    ])
  })

  it('uses a row only once, even when two members look alike', () => {
    const merged = withMembers([team[0]!], [
      { name: 'Daniel', email: null },
      { name: 'Daniel', email: null },
    ])
    expect(merged.map((member) => member.gitlabUser)).toEqual(['ddietrich', null])
  })
})

describe('parseBoardName', () => {
  it('trims the name and insists on one', () => {
    expect(parseBoardName(' CLM ')).toBe('CLM')
    expect(() => parseBoardName('  ')).toThrow('Namen')
    expect(() => parseBoardName('x'.repeat(LIMITS.name + 1))).toThrow(String(LIMITS.name))
  })
})

describe('parseLinks', () => {
  it('keeps the order, drops repeats and refuses anything but board numbers', () => {
    expect(parseLinks([3, 0, 3, 7])).toEqual([3, 0, 7])
    for (const raw of [[-1], ['3'], [1.5], 'abc']) expect(() => parseLinks(raw)).toThrow()
    expect(() => parseLinks(Array.from({ length: LIMITS.links + 1 }, (_, i) => i))).toThrow(String(LIMITS.links))
  })
})

describe('parseToken', () => {
  it('tells keep, delete and replace apart', () => {
    expect(parseToken(undefined, 'T')).toBeUndefined()
    expect(parseToken(null, 'T')).toBeNull()
    expect(parseToken(' glpat-1 ', 'T')).toBe('glpat-1')
    expect(() => parseToken(7, 'T')).toThrow('Text')
  })
})

describe('applySettings', () => {
  it('replaces groups, boards and team but keeps hosts, lanes and the permanent away note', () => {
    const merged = applySettings(base, parseSettings(input))
    expect(merged.gitlab).toMatchObject({ baseUrl: 'https://gitlab.test', groups: ['acme/team', 'acme/other'], staleAfterDays: 7 })
    expect(merged.jira).toMatchObject({
      baseUrl: 'https://jira.test',
      boardId: 42,
      epicsBoardId: null,
      epicsJql: 'type = Epic',
      laneStatus: { done: ['Done'] },
    })
    expect(merged.team).toEqual([
      { name: 'Carla', initials: 'C', away: null, gitlabUser: 'carla', self: false, email: 'carla@acme.test', avatar: null },
      { name: 'Alice', initials: 'A', away: 'Elternzeit', gitlabUser: null, self: false, email: null, avatar: null },
    ])
    expect(base.gitlab.groups).toEqual(['acme/base'])
  })
})

describe('readAs', () => {
  it('makes whoever matches the reader by address or user name "me", and nobody else', () => {
    const team = (owner: string) => readAs(base, owner).team.filter((member) => member.self).map((member) => member.name)
    expect(team('Alice@acme.test')).toEqual(['Alice'])
    expect(team('bob@acme.test')).toEqual([])
    const named = parseConfig({ team: [{ name: 'Dora', email: 'd.dietrich' }] })
    expect(readAs(named, 'D.Dietrich@acme.test').team[0]!.self).toBe(true)
  })
})

describe('settingsOf', () => {
  it('shows the values in effect and hands out addresses only when asked to', () => {
    expect(settingsOf(base, true)).toEqual({
      gitlab: { groups: ['acme/base'], exclude: ['acme/base/old*'] },
      jira: { boardId: 11, jql: null, epicsBoardId: 12, epicsJql: null, weekComponents: ['W1'], team: null },
      team: [
        { name: 'Alice', gitlabUser: null, email: 'alice@acme.test' },
        { name: 'Bob', gitlabUser: 'bob', email: null },
      ],
    })
    expect(settingsOf(base, false).team.map((member) => member.email)).toEqual([null, null])
  })
})
