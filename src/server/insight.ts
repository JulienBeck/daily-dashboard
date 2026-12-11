import type { JiraTeam, JiraTeamMember } from '../shared/settings.js'
import type { JiraConfig } from './config.js'
import { call, detectFlavor, type JiraCredentials, type JiraDeps } from './jira.js'

const API = '/rest/insight/1.0'

interface InsightValue {
  value?: string
  displayValue?: string
  referencedObject?: { objectKey: string; label: string }
}

interface InsightObject {
  objectKey: string
  label: string
  objectType?: { id: number }
  attributes?: { objectTypeAttributeId: number; objectAttributeValues?: InsightValue[] }[]
}

interface InsightAttribute {
  id: number
  name: string
  referenceObjectTypeId?: number
}

interface InsightPage {
  objectEntries?: InsightObject[]
}

const iqlPath = (iql: string, attributes: boolean) =>
  `${API}/iql/objects?iql=${encodeURIComponent(iql)}&resultPerPage=1000&includeAttributes=${attributes}`

const named = (attributes: readonly InsightAttribute[], name: string) =>
  attributes.find((attribute) => attribute.name.toLowerCase() === name.toLowerCase())

export const isTeamKey = (value: string) => /^[A-Z][A-Z0-9_]*-\d+$/.test(value)

export function personName(label: string): string {
  const parts = label.split(',').map((part) => part.trim())
  return parts.length === 2 && parts[0] && parts[1] ? `${parts[1]} ${parts[0]}` : label.trim()
}

export async function fetchTeams(config: JiraConfig, credentials: JiraCredentials, deps: JiraDeps): Promise<JiraTeam[]> {
  const flavor = await detectFlavor(config, credentials, deps)
  const page = await call<InsightPage>(config, credentials, flavor, deps, iqlPath(`objectTypeId = ${config.insight.teamType}`, false))
  return teamsIn(page)
}

const teamsIn = (page: InsightPage): JiraTeam[] =>
  (page.objectEntries ?? [])
    .map((entry) => ({ key: entry.objectKey, name: entry.label.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))

export async function fetchTeamsOf(
  config: JiraConfig,
  credentials: JiraCredentials,
  deps: JiraDeps,
  email: string,
): Promise<JiraTeam[]> {
  const address = email.trim()
  if (!address || /["\\]/.test(address)) throw new Error(`Keine verwendbare Adresse: ${email}`)
  const flavor = await detectFlavor(config, credentials, deps)
  const get = <T>(path: string) => call<T>(config, credentials, flavor, deps, path)
  const { teamType, memberAttribute, emailAttribute } = config.insight
  const member = named(await get<InsightAttribute[]>(`${API}/objecttype/${teamType}/attributes`), memberAttribute)
  if (!member?.referenceObjectTypeId) throw new Error(`Insight-Typ ${teamType} hat kein Referenzattribut ${memberAttribute}`)
  const people = await get<InsightPage>(
    iqlPath(`objectTypeId = ${member.referenceObjectTypeId} AND "${emailAttribute}" = "${address}"`, false),
  )
  const keys = new Set((people.objectEntries ?? []).map((entry) => entry.objectKey))
  if (keys.size === 0) return []
  const teams = await get<InsightPage>(iqlPath(`objectTypeId = ${teamType}`, true))
  return teamsIn({
    objectEntries: (teams.objectEntries ?? []).filter((team) =>
      team.attributes?.some(
        (attribute) =>
          attribute.objectTypeAttributeId === member.id &&
          attribute.objectAttributeValues?.some((value) => keys.has(value.referencedObject?.objectKey ?? '')),
      ),
    ),
  })
}

export async function fetchMembers(
  config: JiraConfig,
  credentials: JiraCredentials,
  deps: JiraDeps,
  key: string,
): Promise<JiraTeamMember[]> {
  if (!isTeamKey(key)) throw new Error(`Kein gültiges Jira-Team: ${key}`)
  const flavor = await detectFlavor(config, credentials, deps)
  const get = <T>(path: string) => call<T>(config, credentials, flavor, deps, `${API}${path}`)
  const definitions = new Map<number, Promise<InsightAttribute[]>>()
  const attributeId = async (object: InsightObject, name: string) => {
    const type = object.objectType?.id
    if (type == null) return null
    let entry = definitions.get(type)
    if (!entry) {
      entry = get<InsightAttribute[]>(`/objecttype/${type}/attributes`)
      definitions.set(type, entry)
    }
    return named(await entry, name)?.id ?? null
  }
  const valuesOf = async (object: InsightObject, name: string) => {
    const id = await attributeId(object, name)
    return object.attributes?.find((attribute) => attribute.objectTypeAttributeId === id)?.objectAttributeValues ?? []
  }

  const team = await get<InsightObject>(`/object/${key}`)
  const references = (await valuesOf(team, config.insight.memberAttribute))
    .map((value) => value.referencedObject)
    .filter((reference): reference is NonNullable<InsightValue['referencedObject']> => reference != null)
  return Promise.all(
    references.map(async (reference) => {
      const person = await get<InsightObject>(`/object/${reference.objectKey}`)
      const email = (await valuesOf(person, config.insight.emailAttribute))[0]
      const address = (email?.value ?? email?.displayValue ?? '').trim()
      return { name: personName(person.label || reference.label), email: address || null }
    }),
  )
}
