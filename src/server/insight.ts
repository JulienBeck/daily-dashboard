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
}

export const isTeamKey = (value: string) => /^[A-Z][A-Z0-9_]*-\d+$/.test(value)

export function personName(label: string): string {
  const parts = label.split(',').map((part) => part.trim())
  return parts.length === 2 && parts[0] && parts[1] ? `${parts[1]} ${parts[0]}` : label.trim()
}

export async function fetchTeams(config: JiraConfig, credentials: JiraCredentials, deps: JiraDeps): Promise<JiraTeam[]> {
  const flavor = await detectFlavor(config, credentials, deps)
  const iql = encodeURIComponent(`objectTypeId = ${config.insight.teamType}`)
  const page = await call<{ objectEntries?: InsightObject[] }>(
    config,
    credentials,
    flavor,
    deps,
    `${API}/iql/objects?iql=${iql}&resultPerPage=1000&includeAttributes=false`,
  )
  return (page.objectEntries ?? [])
    .map((entry) => ({ key: entry.objectKey, name: entry.label.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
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
    return (await entry).find((attribute) => attribute.name.toLowerCase() === name.toLowerCase())?.id ?? null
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
