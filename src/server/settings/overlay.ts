import { SEASONS } from '../../shared/season.js'
import type { BoardSettings, JiraTeamMember, Prefs, PrefsUpdate, SettingsMember, TokenChange } from '../../shared/settings.js'
import { initials, type ConfigMember, type DashboardConfig } from '../config.js'
import { isTeamKey } from '../insight.js'

export const LIMITS = { list: 50, text: 200, jql: 2000, team: 30, name: 60, token: 500, links: 20 } as const

const fail = (message: string): never => {
  throw new Error(message)
}

function text(raw: unknown, what: string, max: number): string | null {
  if (raw == null) return null
  if (typeof raw !== 'string') return fail(`${what} muss Text sein`)
  const value = raw.trim()
  if (value.length > max) return fail(`${what} ist länger als ${max} Zeichen`)
  return value || null
}

function list(raw: unknown, what: string): string[] {
  if (raw == null) return []
  if (!Array.isArray(raw)) return fail(`${what} muss eine Liste sein`)
  const values = raw.map((entry) => text(entry, what, LIMITS.text)).filter((entry): entry is string => entry != null)
  if (values.length > LIMITS.list) fail(`${what}: höchstens ${LIMITS.list} Einträge`)
  return [...new Set(values)]
}

function boardId(raw: unknown, what: string): number | null {
  if (raw == null || raw === '') return null
  const value = typeof raw === 'string' ? Number(raw.trim()) : raw
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    return fail(`${what} muss eine positive ganze Zahl sein`)
  }
  return value
}

function member(raw: unknown): SettingsMember {
  const entry = (raw ?? {}) as Record<string, unknown>
  const name = text(entry.name, 'Name', LIMITS.name) ?? fail('Jedes Teammitglied braucht einen Namen')
  return {
    name,
    gitlabUser: text(entry.gitlabUser, `GitLab-Benutzer von ${name}`, LIMITS.text),
    email: text(entry.email, `Adresse von ${name}`, LIMITS.text),
  }
}

export function parseSettings(raw: unknown): BoardSettings {
  const source = (raw ?? {}) as Record<string, any>
  const gitlab = source.gitlab ?? {}
  const jira = source.jira ?? {}
  if (source.team != null && !Array.isArray(source.team)) fail('Das Team muss eine Liste sein')
  const team = ((source.team as unknown[] | undefined) ?? []).map(member)
  if (team.length > LIMITS.team) fail(`Team: höchstens ${LIMITS.team} Personen`)
  const names = team.map((entry) => entry.name.toLowerCase())
  const twice = names.find((name, index) => names.indexOf(name) !== index)
  if (twice) fail(`Der Name „${team[names.indexOf(twice)]!.name}“ steht doppelt im Team`)
  return {
    gitlab: { groups: list(gitlab.groups, 'GitLab-Gruppe'), exclude: list(gitlab.exclude, 'Ausschluss') },
    jira: {
      boardId: boardId(jira.boardId, 'Die Board-Nummer'),
      jql: text(jira.jql, 'Die Sprint-Abfrage', LIMITS.jql),
      epicsBoardId: boardId(jira.epicsBoardId, 'Die Epic-Board-Nummer'),
      epicsJql: text(jira.epicsJql, 'Die Epic-Abfrage', LIMITS.jql),
      weekComponents: list(jira.weekComponents, 'Wochen-Komponente'),
      team: teamKey(jira.team),
    },
    team,
  }
}

function teamKey(raw: unknown): string | null {
  const value = text(raw, 'Das Jira-Team', LIMITS.text)
  if (value != null && !isTeamKey(value)) fail(`Das Jira-Team „${value}“ ist kein Schlüssel wie ITSM-26486`)
  return value
}

export const parseBoardName = (raw: unknown): string =>
  text(raw, 'Der Name des Boards', LIMITS.name) ?? fail('Das Board braucht einen Namen')

export function parseLinks(raw: unknown): number[] {
  if (!Array.isArray(raw)) return fail('Die Reiter müssen eine Liste sein')
  const ids = raw.map((entry) =>
    typeof entry === 'number' && Number.isSafeInteger(entry) && entry >= 0 ? entry : fail('Unbekanntes Board in den Reitern'),
  )
  const unique = [...new Set(ids)]
  if (unique.length > LIMITS.links) fail(`Höchstens ${LIMITS.links} Reiter`)
  return unique
}

const PREF_CHECKS: { [K in keyof Prefs]-?: (value: unknown) => boolean } = {
  lang: (value) => value === 'de' || value === 'en',
  sound: (value) => typeof value === 'boolean',
  backdrop: (value) => value === 'current' || SEASONS.some((season) => season.key === value),
  timerAsk: (value) => typeof value === 'boolean',
  hideCommits: (value) => typeof value === 'boolean',
}

export function parsePrefs(raw: unknown): PrefsUpdate {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return fail('Die Vorlieben müssen ein Objekt sein')
  const update: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(raw)) {
    if (name === 'quiet') {
      if (typeof value !== 'boolean') fail('quiet muss wahr oder falsch sein')
    } else if (!(name in PREF_CHECKS)) {
      fail(`Unbekannte Vorliebe: ${name}`)
    } else if (value !== null && !PREF_CHECKS[name as keyof Prefs](value)) {
      fail(`Ungültiger Wert für ${name}`)
    }
    update[name] = value
  }
  return update as PrefsUpdate
}

export function applyPrefs(current: Prefs, update: PrefsUpdate): Prefs {
  const next: Record<string, unknown> = { ...current }
  for (const name of Object.keys(PREF_CHECKS)) {
    const value = update[name as keyof Prefs]
    if (value === null) delete next[name]
    else if (value !== undefined) next[name] = value
  }
  return next as Prefs
}

export function parseToken(raw: unknown, what: string): TokenChange {
  if (raw === undefined) return undefined
  if (raw === null) return null
  return text(raw, what, LIMITS.token)
}

export function settingsOf(config: DashboardConfig, withAddresses: boolean): BoardSettings {
  return {
    gitlab: { groups: [...config.gitlab.groups], exclude: [...config.gitlab.exclude] },
    jira: {
      boardId: config.jira.boardId,
      jql: config.jira.jql,
      epicsBoardId: config.jira.epicsBoardId,
      epicsJql: config.jira.epicsJql,
      weekComponents: [...config.jira.weekComponents],
      team: config.jira.team,
    },
    team: config.team.map((entry) => ({
      name: entry.name,
      gitlabUser: entry.gitlabUser,
      email: withAddresses ? entry.email : null,
    })),
  }
}

export const isViewer = (address: string | null, viewer: string) => {
  const value = address?.trim().toLowerCase()
  const email = viewer.trim().toLowerCase()
  return value != null && (value === email || value === email.split('@')[0])
}

export function readAs(config: DashboardConfig, owner: string): DashboardConfig {
  return { ...config, team: config.team.map((entry) => ({ ...entry, self: isViewer(entry.email, owner) })) }
}

export function applySettings(base: DashboardConfig, settings: BoardSettings): DashboardConfig {
  const known = new Map(base.team.map((entry) => [entry.name.toLowerCase(), entry]))
  const team = settings.team.map(
    (entry): ConfigMember => ({
      name: entry.name,
      initials: initials(entry.name),
      away: known.get(entry.name.toLowerCase())?.away ?? null,
      gitlabUser: entry.gitlabUser,
      self: false,
      email: entry.email,
      avatar: null,
    }),
  )
  return {
    ...base,
    gitlab: { ...base.gitlab, groups: settings.gitlab.groups, exclude: settings.gitlab.exclude },
    jira: { ...base.jira, ...settings.jira, team: settings.jira.team ?? null },
    team,
  }
}

const sameMember = (entry: ConfigMember, member: JiraTeamMember) =>
  (member.email != null && isViewer(entry.email, member.email)) || entry.name.toLowerCase() === member.name.toLowerCase()

export const withoutCommits = (team: readonly ConfigMember[], hidden: readonly string[]): ConfigMember[] =>
  team.map((member) =>
    hidden.some((email) => isViewer(member.email, email)) ? { ...member, gitlabUser: null, self: false } : member,
  )

export function withMembers(
  team: readonly ConfigMember[],
  members: readonly JiraTeamMember[],
  directory: readonly ConfigMember[] = [],
): ConfigMember[] {
  const used = new Set<ConfigMember>()
  const fromJira = members.map((member): ConfigMember => {
    const known = team.find((entry) => !used.has(entry) && sameMember(entry, member))
    if (known) {
      used.add(known)
      return { ...known, email: member.email ?? known.email }
    }
    const listed = directory.find((entry) => sameMember(entry, member))
    return {
      name: member.name,
      initials: initials(member.name),
      away: listed?.away ?? null,
      gitlabUser: listed?.gitlabUser ?? null,
      self: listed?.self ?? false,
      email: member.email,
      avatar: null,
    }
  })
  return [...fromJira, ...team.filter((entry) => !used.has(entry))]
}
