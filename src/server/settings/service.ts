import {
  type BoardSummary,
  type BoardTab,
  type BoardView,
  type BoardSettings,
  FILE_BOARD,
  type JiraTeam,
  type JiraTeamMember,
  type PrefsView,
  type SettingsView,
  type TeamBoard,
  type TokenChange,
} from '../../shared/settings.js'
import type { ConfigMember, DashboardConfig } from '../config.js'
import type { Db } from '../db.js'
import type { JiraCredentials } from '../jira.js'
import {
  applyPrefs,
  applySettings,
  isViewer,
  parseBoardName,
  parseLinks,
  parsePrefs,
  parseSettings,
  parseToken,
  readAs,
  settingsOf,
  withMembers,
  withoutCommits,
} from './overlay.js'
import type { Sealer } from './sealer.js'
import {
  deleteBoard,
  insertBoard,
  type LinkRow,
  loadAllLinks,
  loadBoards,
  loadHiddenCommits,
  loadLinks,
  loadPerson,
  type StoredPerson,
  storeLinks,
  storePerson,
  updateBoard,
} from './store.js'

export interface BoardContext {
  scope: string
  board: BoardTab
  config: DashboardConfig
  gitlabToken: string
  jira: JiraCredentials
}

export interface SettingsDeps {
  db: Db | null
  sealer: Sealer | null
  base: DashboardConfig
  warn: (message: string) => void
  members?: (team: string, jira: JiraCredentials) => Promise<JiraTeamMember[] | null>
  teamsOf?: (email: string, jira: JiraCredentials) => Promise<JiraTeam[] | null>
  allTeams?: (jira: JiraCredentials) => Promise<JiraTeam[] | null>
}

interface KnownBoard extends BoardTab {
  editable: boolean
  config: DashboardConfig
}

export const boardScope = (id: number) => `board:${id}:`
export const userScope = (email: string) => `user:${email.trim().toLowerCase()}:`

const NOBODY: StoredPerson = { gitlabToken: null, jiraToken: null, quiet: false, prefs: {} }
export const NO_JIRA: JiraCredentials = { token: '', email: null }

function memo<K, V>(load: (key: K) => Promise<V>) {
  const entries = new Map<K, Promise<V>>()
  const get = (key: K) => {
    let entry = entries.get(key)
    if (!entry) {
      entry = load(key)
      entries.set(key, entry)
      entry.catch(() => entries.delete(key))
    }
    return entry
  }
  return { get, forget: (key: K) => entries.delete(key), clear: () => entries.clear() }
}

export function createSettings({
  db,
  sealer,
  base,
  warn,
  members = () => Promise.resolve(null),
  teamsOf = () => Promise.resolve(null),
  allTeams = () => Promise.resolve(null),
}: SettingsDeps) {
  const fileBoard: KnownBoard = { id: FILE_BOARD, name: base.boardName, editable: false, config: base }
  const fileTab: BoardTab = { id: FILE_BOARD, name: base.boardName }
  const anonymous: BoardContext = { scope: boardScope(FILE_BOARD), board: fileTab, config: base, gitlabToken: '', jira: NO_JIRA }
  const key = (email: string) => email.trim().toLowerCase()
  const people = memo((email: string) => loadPerson(db!, email))
  const links = memo((email: string) => loadLinks(db!, email))
  const stored = memo<'all', KnownBoard[]>(async () =>
    (await loadBoards(db!)).map(
      (board): KnownBoard => ({ id: board.id, name: board.name, editable: true, config: applySettings(base, board.settings) }),
    ),
  )
  const hidden = memo<'all', string[]>(() => loadHiddenCommits(db!))
  const shown = async (config: DashboardConfig): Promise<DashboardConfig> =>
    db ? { ...config, team: withoutCommits(config.team, await hiddenEmails()) } : config
  const hiddenEmails = () =>
    hidden.get('all').catch((error: unknown) => {
      warn(`Wer seine Commits verbirgt, ist nicht lesbar: ${String(error)}`)
      return []
    })
  const all = async () => (db ? [fileBoard, ...(await stored.get('all'))] : [fileBoard])
  const find = async (id: number) => (await all()).find((board) => board.id === id) ?? null

  const open = (sealed: string | null, email: string, what: string): string | null => {
    if (sealed == null) return null
    if (!sealer) {
      warn(`${what}-Token von ${email} liegt vor, aber SETTINGS_KEY fehlt — ohne ihn liest das Board nichts`)
      return null
    }
    try {
      return sealer.open(sealed, email)
    } catch {
      warn(`${what}-Token von ${email} lässt sich nicht entschlüsseln — SETTINGS_KEY geändert?`)
      return null
    }
  }

  async function jiraOf(email: string | null): Promise<JiraCredentials> {
    if (!db || !email) return NO_JIRA
    const row = await people.get(key(email)).catch(() => null)
    const token = open(row?.jiraToken ?? null, email, 'Jira')
    return token ? { token, email } : NO_JIRA
  }

  async function teamOf(config: DashboardConfig, jira: JiraCredentials): Promise<ConfigMember[]> {
    if (!config.jira.team || !jira.token) return config.team
    const found = await members(config.jira.team, jira)
    return found ? withMembers(config.team, found, base.team) : config.team
  }

  const teamBoard = (team: string): BoardSettings => ({
    gitlab: { groups: [...base.gitlab.groups], exclude: [...base.gitlab.exclude] },
    jira: { boardId: null, jql: null, epicsBoardId: null, epicsJql: null, weekComponents: [...base.jira.weekComponents], team },
    team: [],
  })

  async function ensureTeams(email: string): Promise<string[]> {
    const jira = await jiraOf(email)
    const teams = db && jira.token
      ? await teamsOf(email, jira).catch((error: unknown) => {
          warn(`Jira-Teams von ${email} nicht lesbar: ${String(error)}`)
          return null
        })
      : null
    if (!teams?.length) return []
    await openBoards(teams, email)
    return teams.map((team) => team.key)
  }

  async function openBoards(teams: readonly JiraTeam[], email: string): Promise<Map<string, number>> {
    const boards = await all()
    const ids = new Map<string, number>()
    for (const board of boards) if (board.config.jira.team && !ids.has(board.config.jira.team)) ids.set(board.config.jira.team, board.id)
    const names = boards.map((board) => board.name.toLowerCase())
    let opened = false
    for (const team of teams.filter((entry) => !ids.has(entry.key))) {
      const name = names.includes(team.name.toLowerCase()) ? `${team.name} (${team.key})` : team.name
      names.push(name.toLowerCase())
      ids.set(team.key, await insertBoard(db!, name, teamBoard(team.key), email))
      opened = true
    }
    if (opened) stored.clear()
    return ids
  }

  async function boardOfTeam(email: string, key: string): Promise<TeamBoard> {
    requireDb()
    const team = (await allTeams(await jiraOf(email)))?.find((entry) => entry.key === key)
    if (!team) throw new Error(`Unbekanntes Jira-Team: ${key}`)
    const id = (await openBoards([team], email)).get(key)!
    return { id, boards: await catalog(email) }
  }

  const ensuring = new Map<string, Promise<string[]>>()
  const teamsFor = (email: string) => {
    let entry = ensuring.get(key(email))
    if (!entry) {
      entry = ensureTeams(email).finally(() => ensuring.delete(key(email)))
      ensuring.set(key(email), entry)
    }
    return entry
  }

  async function automaticFor(email: string): Promise<number[]> {
    const mine = await teamsFor(email)
    const boards = await all()
    const jira = await jiraOf(email)
    const teams = await Promise.all(boards.map((board) => teamOf(board.config, jira)))
    const inJira = (board: KnownBoard) => board.config.jira.team != null && mine.includes(board.config.jira.team)
    const replaced = (board: KnownBoard) => board.id === FILE_BOARD && mine.length > 0 && !inJira(board)
    return boards
      .filter((board, index) => !replaced(board) && (inJira(board) || teams[index]!.some((member) => isViewer(member.email, email))))
      .map((board) => board.id)
  }

  async function visibleFor(email: string): Promise<{ tabs: number[]; automatic: number[] }> {
    const automatic = await automaticFor(email)
    const [rows, boards] = await Promise.all([links.get(key(email)), all()])
    const exists = (id: number) => boards.some((board) => board.id === id)
    const hidden = new Set(rows.filter((row) => row.hidden).map((row) => row.boardId))
    const ordered = rows
      .filter((row) => !row.hidden && (row.manual || automatic.includes(row.boardId)) && exists(row.boardId))
      .map((row) => row.boardId)
    const rest = automatic.filter((id) => !hidden.has(id) && !ordered.includes(id))
    return { tabs: [...ordered, ...rest], automatic }
  }

  async function chosen(email: string, requested: number | null): Promise<KnownBoard> {
    const { tabs } = await visibleFor(email)
    const allowed = tabs.length ? tabs : [FILE_BOARD]
    const asked = requested != null && allowed.includes(requested) ? await find(requested) : null
    if (asked) return asked
    return (tabs.length ? await find(tabs[0]!) : null) ?? fileBoard
  }

  async function contextFor(email: string | null, requested: number | null = null): Promise<BoardContext> {
    if (!db || !email) return { ...anonymous, config: await shown(base) }
    const loaded = await Promise.all([people.get(key(email)), chosen(email, requested)]).catch((error: unknown) => {
      warn(`Einstellungen von ${email} nicht lesbar: ${String(error)}`)
      return null
    })
    if (!loaded) return anonymous
    const [row, board] = loaded
    const gitlabToken = open(row?.gitlabToken ?? null, email, 'GitLab') ?? ''
    const jiraToken = open(row?.jiraToken ?? null, email, 'Jira')
    const jira = jiraToken ? { token: jiraToken, email } : NO_JIRA
    const config = { ...board.config, team: await teamOf(board.config, jira) }
    return {
      scope: `${boardScope(board.id)}${userScope(email)}`,
      board: { id: board.id, name: board.name },
      config: await shown(gitlabToken ? readAs(config, email) : config),
      gitlabToken,
      jira,
    }
  }

  async function tabs(email: string | null): Promise<BoardTab[]> {
    if (!db || !email) return []
    const visible = await visibleFor(email)
    const boards = await all()
    return visible.tabs
      .map((id) => boards.find((board) => board.id === id))
      .filter((board): board is KnownBoard => board != null)
      .map((board) => ({ id: board.id, name: board.name }))
  }

  async function usersOf(email: string | null): Promise<Map<number, Set<string>>> {
    const boards = await all()
    const jira = await jiraOf(email)
    const rows = db ? await loadAllLinks(db) : []
    const users = new Map<number, Set<string>>()
    for (const board of boards) {
      const hidden = new Set(rows.filter((row) => row.boardId === board.id && row.hidden).map((row) => row.email))
      const team = (await teamOf(board.config, jira))
        .map((member) => member.email?.trim().toLowerCase())
        .filter((email): email is string => Boolean(email) && ![...hidden].some((gone) => isViewer(email!, gone)))
      const linked = rows.filter((row) => row.boardId === board.id && row.manual && !row.hidden).map((row) => row.email)
      users.set(board.id, new Set([...team, ...linked]))
    }
    return users
  }

  async function catalog(email: string | null): Promise<BoardSummary[]> {
    const [boards, users] = await Promise.all([all(), usersOf(email)])
    return boards.map((board) => ({
      id: board.id,
      name: board.name,
      editable: board.editable,
      users: users.get(board.id)?.size ?? 0,
      team: board.config.jira.team,
    }))
  }

  async function view(email: string | null): Promise<SettingsView> {
    const canSave = db != null && email != null
    const row = canSave ? await people.get(key(email!)) : null
    const visible = canSave ? await visibleFor(email!) : { tabs: [], automatic: [] }
    return {
      canSave,
      canStoreTokens: canSave && sealer != null,
      tokens: { gitlab: row?.gitlabToken != null, jira: row?.jiraToken != null },
      quiet: row?.quiet ?? false,
      boards: await catalog(email),
      linked: visible.tabs,
      automatic: visible.automatic,
    }
  }

  async function board(email: string | null, id: number): Promise<BoardView> {
    const summary = (await catalog(email)).find((entry) => entry.id === id)
    const known = await find(id)
    if (!summary || !known) throw new Error(`Unbekanntes Board: ${id}`)
    return { ...summary, settings: settingsOf(known.config, email != null) }
  }

  const sealed = (change: TokenChange, current: string | null, email: string): string | null => {
    if (change === undefined) return current
    if (change === null) return null
    if (!sealer) throw new Error('SETTINGS_KEY ist nicht gesetzt — persönliche Tokens lassen sich nicht speichern')
    return sealer.seal(change, email)
  }

  function requireDb(): Db {
    if (!db) throw new Error('DATABASE_URL ist nicht gesetzt')
    return db
  }

  async function save(email: string, body: unknown): Promise<SettingsView> {
    const store = requireDb()
    const input = (body ?? {}) as {
      links?: unknown
      board?: { id?: unknown; name?: unknown; settings?: unknown }
      quiet?: unknown
      tokens?: { gitlab?: unknown; jira?: unknown }
    }
    const known = await catalog(email)
    const wanted = parseLinks(input.links ?? [])
    const unknown = wanted.find((id) => !known.some((entry) => entry.id === id))
    if (unknown != null) throw new Error(`Unbekanntes Board in den Reitern: ${unknown}`)

    const draft = input.board == null ? null : parseDraft(input.board, known)
    const gitlab = parseToken(input.tokens?.gitlab, 'Der GitLab-Token')
    const jiraToken = parseToken(input.tokens?.jira, 'Der Jira-Token')
    if (input.quiet !== undefined && typeof input.quiet !== 'boolean') throw new Error('quiet muss wahr oder falsch sein')
    const quiet = input.quiet as boolean | undefined

    if (gitlab !== undefined || jiraToken !== undefined || quiet !== undefined) {
      const current = (await people.get(key(email))) ?? NOBODY
      const next = {
        gitlabToken: sealed(gitlab, current.gitlabToken, email),
        jiraToken: sealed(jiraToken, current.jiraToken, email),
        quiet: quiet ?? current.quiet,
        prefs: current.prefs,
      }
      people.forget(key(email))
      await storePerson(store, email, next)
    }

    if (draft?.id != null) {
      await updateBoard(store, draft.id, draft.name, draft.settings, email)
      stored.clear()
    } else if (draft) {
      wanted.push(await insertBoard(store, draft.name, draft.settings, email))
      stored.clear()
    }

    const automatic = await automaticFor(email)
    const rows: LinkRow[] = [
      ...wanted.map((boardId) => ({ boardId, manual: !automatic.includes(boardId), hidden: false })),
      ...automatic.filter((id) => !wanted.includes(id)).map((boardId) => ({ boardId, manual: false, hidden: true })),
    ]
    links.forget(key(email))
    await storeLinks(store, email, rows)
    return view(email)
  }

  function parseDraft(raw: { id?: unknown; name?: unknown; settings?: unknown }, known: readonly BoardSummary[]) {
    const id = raw.id == null ? null : Number(raw.id)
    if (id === FILE_BOARD) throw new Error('Die Vorgabe kommt aus der Konfiguration und lässt sich hier nicht ändern')
    if (id != null && !known.some((entry) => entry.id === id && entry.editable)) {
      throw new Error(`Unbekanntes Board: ${String(raw.id)}`)
    }
    const name = parseBoardName(raw.name)
    const clash = known.find((entry) => entry.id !== id && entry.name.toLowerCase() === name.toLowerCase())
    if (clash) throw new Error(`Ein Board „${clash.name}“ gibt es schon`)
    return { id, name, settings: parseSettings(raw.settings) }
  }

  async function prefsOf(email: string | null): Promise<PrefsView> {
    if (!db || !email) return { canSave: false, prefs: {}, quiet: false }
    const row = (await people.get(key(email))) ?? NOBODY
    return { canSave: true, prefs: row.prefs, quiet: row.quiet }
  }

  async function savePrefs(email: string, body: unknown): Promise<PrefsView> {
    const store = requireDb()
    const update = parsePrefs(body)
    const current = (await people.get(key(email))) ?? NOBODY
    people.forget(key(email))
    await storePerson(store, email, { ...current, quiet: update.quiet ?? current.quiet, prefs: applyPrefs(current.prefs, update) })
    hidden.clear()
    return prefsOf(email)
  }

  async function remove(email: string, id: number): Promise<SettingsView> {
    const store = requireDb()
    if (id === FILE_BOARD) throw new Error('Die Vorgabe kommt aus der Konfiguration und lässt sich nicht löschen')
    if (!(await find(id))) throw new Error(`Unbekanntes Board: ${id}`)
    const others = [...((await usersOf(email)).get(id) ?? [])].filter((user) => !isViewer(user, email)).length
    if (others > 0) throw new Error(`Das Board steht noch bei ${others} weiteren Personen als Reiter`)
    await deleteBoard(store, id)
    stored.clear()
    links.clear()
    return view(email)
  }

  return { contextFor, tabs, view, board, save, remove, prefsOf, savePrefs, boardOfTeam }
}
