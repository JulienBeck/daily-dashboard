import { describe, expect, it, vi } from 'vitest'
import { parseConfig } from './config.js'
import { fetchMembers, fetchTeams, fetchTeamsOf, isTeamKey, personName } from './insight.js'

const config = parseConfig({ jira: { baseUrl: 'https://jira.test', flavor: 'server' } }).jira
const credentials = { token: 'secret', email: null }

const respond = (routes: Record<string, unknown>) =>
  vi.fn(async (url: string) => {
    const path = url.replace('https://jira.test', '')
    if (!(path in routes)) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) }
    return { ok: true, status: 200, statusText: 'OK', json: async () => routes[path] }
  })

const deps = (routes: Record<string, unknown>) => ({ fetch: respond(routes) as unknown as typeof fetch, now: () => new Date() })

const TEAM_ATTRIBUTES = [
  { id: 174, name: 'Name' },
  { id: 362, name: 'Member' },
  { id: 1372, name: 'EscServiceManager' },
]
const USER_ATTRIBUTES = [
  { id: 900, name: 'Name' },
  { id: 901, name: 'E-Mail' },
]

const person = (key: string, label: string, email: string | null) => ({
  objectKey: key,
  label,
  objectType: { id: 65 },
  attributes: email ? [{ objectTypeAttributeId: 901, objectAttributeValues: [{ value: email }] }] : [],
})

const routes = {
  '/rest/insight/1.0/object/ITSM-26486': {
    objectKey: 'ITSM-26486',
    label: 'DEV nscale AI',
    objectType: { id: 47 },
    attributes: [
      {
        objectTypeAttributeId: 362,
        objectAttributeValues: [
          { referencedObject: { objectKey: 'ITSM-1', label: 'Dietrich, Daniel' } },
          { referencedObject: { objectKey: 'ITSM-2', label: 'Beck, Julien' } },
        ],
      },
      { objectTypeAttributeId: 1372, objectAttributeValues: [{ referencedObject: { objectKey: 'ITSM-9', label: 'Boss, Big' } }] },
    ],
  },
  '/rest/insight/1.0/objecttype/47/attributes': TEAM_ATTRIBUTES,
  '/rest/insight/1.0/objecttype/65/attributes': USER_ATTRIBUTES,
  '/rest/insight/1.0/object/ITSM-1': person('ITSM-1', 'Dietrich, Daniel', 'D.Dietrich@acme.test'),
  '/rest/insight/1.0/object/ITSM-2': person('ITSM-2', 'Beck, Julien', null),
}

describe('fetchMembers', () => {
  it('follows the member references to their address, and ignores the escalation contacts', async () => {
    expect(await fetchMembers(config, credentials, deps(routes), 'ITSM-26486')).toEqual([
      { name: 'Daniel Dietrich', email: 'D.Dietrich@acme.test' },
      { name: 'Julien Beck', email: null },
    ])
  })

  it('reads the attribute names from the configuration', async () => {
    const renamed = parseConfig({
      jira: { baseUrl: 'https://jira.test', flavor: 'server', insight: { memberAttribute: 'EscServiceManager' } },
    }).jira
    const custom = { ...routes, '/rest/insight/1.0/object/ITSM-9': person('ITSM-9', 'Boss, Big', 'boss@acme.test') }
    expect(await fetchMembers(renamed, credentials, deps(custom), 'ITSM-26486')).toEqual([
      { name: 'Big Boss', email: 'boss@acme.test' },
    ])
  })

  it('asks for the attribute list of each type only once', async () => {
    const fake = deps(routes)
    await fetchMembers(config, credentials, fake, 'ITSM-26486')
    const asked = vi.mocked(fake.fetch).mock.calls.map((call) => String(call[0]))
    expect(asked.filter((url) => url.endsWith('/objecttype/65/attributes'))).toHaveLength(1)
  })

  it('refuses anything that is not an object key before asking Jira', async () => {
    const fake = deps(routes)
    await expect(fetchMembers(config, credentials, fake, '../admin')).rejects.toThrow('Kein gültiges Jira-Team')
    expect(fake.fetch).not.toHaveBeenCalled()
  })

  it('passes a Jira error on', async () => {
    await expect(fetchMembers(config, credentials, deps({}), 'ITSM-26486')).rejects.toThrow('Jira 404')
  })
})

describe('fetchTeams', () => {
  it('lists the teams of the configured type by name', async () => {
    const iql = encodeURIComponent('objectTypeId = 47')
    const fake = deps({
      [`/rest/insight/1.0/iql/objects?iql=${iql}&resultPerPage=1000&includeAttributes=false`]: {
        objectEntries: [
          { objectKey: 'ITSM-23439', label: 'DEV Team Application Layer' },
          { objectKey: 'ITSM-24842', label: ' CONS ECM-SAP' },
        ],
      },
    })
    expect(await fetchTeams(config, credentials, fake)).toEqual([
      { key: 'ITSM-24842', name: 'CONS ECM-SAP' },
      { key: 'ITSM-23439', name: 'DEV Team Application Layer' },
    ])
    expect(vi.mocked(fake.fetch).mock.calls[0]![1]).toMatchObject({ headers: { authorization: 'Bearer secret' } })
  })
})

describe('fetchTeamsOf', () => {
  const iql = (query: string, attributes: boolean) =>
    `/rest/insight/1.0/iql/objects?iql=${encodeURIComponent(query)}&resultPerPage=1000&includeAttributes=${attributes}`
  const team = (key: string, label: string, members: string[], others: string[] = []) => ({
    objectKey: key,
    label,
    attributes: [
      { objectTypeAttributeId: 362, objectAttributeValues: members.map((objectKey) => ({ referencedObject: { objectKey, label: '' } })) },
      { objectTypeAttributeId: 1372, objectAttributeValues: others.map((objectKey) => ({ referencedObject: { objectKey, label: '' } })) },
    ],
  })
  const teamRoutes = {
    '/rest/insight/1.0/objecttype/47/attributes': [
      { id: 174, name: 'Name' },
      { id: 362, name: 'Member', referenceObjectTypeId: 65 },
      { id: 1372, name: 'EscServiceManager', referenceObjectTypeId: 65 },
    ],
    [iql('objectTypeId = 65 AND "E-Mail" = "J.Beck@acme.test"', false)]: { objectEntries: [{ objectKey: 'ITSM-2', label: 'Beck, Julien' }] },
    [iql('objectTypeId = 47', true)]: {
      objectEntries: [
        team('ITSM-26486', 'DEV nscale AI', ['ITSM-1', 'ITSM-2']),
        team('ITSM-23439', 'DEV Team Application Layer', ['ITSM-1']),
        team('ITSM-24842', 'CONS ECM-SAP', ['ITSM-7'], ['ITSM-2']),
        team('ITSM-30000', ' Architektur', ['ITSM-2']),
      ],
    },
  }

  it('finds the person by address and lists the teams naming them as a member', async () => {
    expect(await fetchTeamsOf(config, credentials, deps(teamRoutes), ' J.Beck@acme.test ')).toEqual([
      { key: 'ITSM-30000', name: 'Architektur' },
      { key: 'ITSM-26486', name: 'DEV nscale AI' },
    ])
  })

  it('stops after the person search when nobody has that address', async () => {
    const fake = deps({ ...teamRoutes, [iql('objectTypeId = 65 AND "E-Mail" = "eve@acme.test"', false)]: { objectEntries: [] } })
    expect(await fetchTeamsOf(config, credentials, fake, 'eve@acme.test')).toEqual([])
    expect(vi.mocked(fake.fetch).mock.calls.map((call) => String(call[0])).some((url) => url.includes('includeAttributes=true'))).toBe(false)
  })

  it('refuses an address that would break out of the query', async () => {
    const fake = deps(teamRoutes)
    await expect(fetchTeamsOf(config, credentials, fake, 'x" OR "1" = "1')).rejects.toThrow('Keine verwendbare Adresse')
    expect(fake.fetch).not.toHaveBeenCalled()
  })

  it('says so when the member attribute points nowhere', async () => {
    const fake = deps({ ...teamRoutes, '/rest/insight/1.0/objecttype/47/attributes': [{ id: 362, name: 'Member' }] })
    await expect(fetchTeamsOf(config, credentials, fake, 'J.Beck@acme.test')).rejects.toThrow('kein Referenzattribut Member')
  })
})

describe('personName', () => {
  it('turns "last, first" around and leaves everything else as it is', () => {
    expect(personName('Dietrich, Daniel')).toBe('Daniel Dietrich')
    expect(personName('Service Account')).toBe('Service Account')
    expect(personName('a, b, c')).toBe('a, b, c')
  })
})

describe('isTeamKey', () => {
  it('takes object keys only', () => {
    expect(isTeamKey('ITSM-26486')).toBe(true)
    for (const raw of ['itsm-1', 'ITSM-', 'ITSM-1/x', '26486', '']) expect(isTeamKey(raw)).toBe(false)
  })
})
