import { describe, expect, it } from 'vitest'
import type { JiraConfig } from '../questlog/config.js'
import { createPeople, NO_PERSONAL_JIRA, PEOPLE_SECONDS } from './people.js'

const jira: JiraConfig = {
  baseUrl: 'https://jira.test',
  flavor: 'server',
  storyPointsField: null,
  epicLinkField: null,
  epicNameField: null,
  doneStatusCategories: ['done'],
  doingStatusCategories: ['indeterminate'],
  openStatusCategories: ['new'],
  maxQuests: 100,
}

const julien = { key: 'JIRAUSER1', name: 'jbeck', displayName: 'Julien Beck' }
const daniel = { key: 'JIRAUSER4', name: 'D.Dietrich', displayName: 'Daniel Dietrich' }
const tokens: Record<string, unknown> = { 'Bearer t-julien': julien, 'Bearer t-daniel': daniel }
const viewer = (email: string) => ({ email, name: email, member: null })
const asker = (email: string, token: string) => ({ viewer: viewer(email), jira: { token, email } })

function setup(up: () => boolean = () => true) {
  const clock = { now: new Date('2026-11-24T09:00:00.000Z') }
  const calls: string[] = []
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    const auth = new Headers(init?.headers).get('authorization') ?? ''
    calls.push(`${url.pathname} ${auth}`)
    const body = url.pathname.endsWith('/myself') && up() ? tokens[auth] : undefined
    return body === undefined ? new Response('nope', { status: 500 }) : new Response(JSON.stringify(body))
  }) as typeof globalThis.fetch
  return { people: createPeople(jira, { fetch, now: () => clock.now }), calls, clock }
}

describe('createPeople', () => {
  it('is the owner of the personal token, asked through /myself', async () => {
    const { people, calls } = setup()

    expect((await people.who(asker('d.dietrich@x.test', 't-daniel'))).id).toBe('JIRAUSER4')
    expect(calls).toEqual(['/rest/api/2/myself Bearer t-daniel'])
  })

  it('refuses without a personal token instead of asking as somebody else', async () => {
    const { people, calls } = setup()

    await expect(people.who({ viewer: viewer('d.dietrich@x.test'), jira: { token: '', email: null } })).rejects.toThrow(
      NO_PERSONAL_JIRA,
    )
    await expect(people.who({ viewer: null, jira: { token: 't-julien', email: null } })).rejects.toThrow(NO_PERSONAL_JIRA)
    expect(calls).toEqual([])
  })

  it('asks Jira once per address and not again within the cache time', async () => {
    const { people, calls, clock } = setup()

    await people.who(asker('d.dietrich@x.test', 't-daniel'))
    await people.who(asker('D.Dietrich@X.test', 't-daniel'))
    expect(calls).toHaveLength(1)

    clock.now = new Date(clock.now.getTime() + PEOPLE_SECONDS * 1000)
    await people.who(asker('d.dietrich@x.test', 't-daniel'))
    expect(calls).toHaveLength(2)
  })

  it('keeps two signed-in people apart', async () => {
    const { people } = setup()

    expect((await people.who(asker('j.beck@x.test', 't-julien'))).id).toBe('JIRAUSER1')
    expect((await people.who(asker('d.dietrich@x.test', 't-daniel'))).id).toBe('JIRAUSER4')
  })

  it('forgets a failed lookup, so the next request tries again', async () => {
    let up = false
    const { people } = setup(() => up)

    await expect(people.who(asker('d.dietrich@x.test', 't-daniel'))).rejects.toThrow()
    up = true
    expect((await people.who(asker('d.dietrich@x.test', 't-daniel'))).id).toBe('JIRAUSER4')
  })
})
