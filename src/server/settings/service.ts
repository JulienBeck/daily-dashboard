import {
  type BoardSummary,
  type BoardTab,
  type BoardView,
  FILE_BOARD,
  type SettingsView,
  type TokenChange,
} from '../../shared/settings.js'
import type { DashboardConfig } from '../config.js'
import type { Db } from '../db.js'
import type { JiraCredentials } from '../jira.js'
import { applySettings, parseBoardName, parseLinks, parseSettings, parseToken, readAs, settingsOf } from './overlay.js'
import type { Sealer } from './sealer.js'
import {
  deleteBoard,
  insertBoard,
  listBoards,
  loadBoard,
  loadLinks,
  loadPerson,
  othersOn,
  type StoredBoard,
  type StoredPerson,
  storeLinks,
  storePerson,
  updateBoard,
  usersOfFileBoard,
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
  gitlabToken: string
  jira: JiraCredentials
  warn: (message: string) => void
}

export const boardScope = (id: number) => `board:${id}:`
export const userScope = (email: string) => `user:${email.trim().toLowerCase()}:`

const NOBODY: StoredPerson = { gitlabToken: null, jiraToken: null, quiet: false }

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

export function createSettings({ db, sealer, base, gitlabToken, jira, warn }: SettingsDeps) {
  const fileTab: BoardTab = { id: FILE_BOARD, name: base.boardName }
  const shared: BoardContext = { scope: boardScope(FILE_BOARD), board: fileTab, config: base, gitlabToken, jira }
  const key = (email: string) => email.trim().toLowerCase()
  const people = memo((email: string) => loadPerson(db!, email))
  const links = memo((email: string) => loadLinks(db!, email))
  const boards = memo((id: number) => loadBoard(db!, id))

  const open = (sealed: string | null, email: string, what: string): string | null => {
    if (sealed == null) return null
    if (!sealer) {
      warn(`${what}-Token von ${email} liegt vor, aber SETTINGS_KEY fehlt — es gilt der gemeinsame Token`)
      return null
    }
    try {
      return sealer.open(sealed, email)
    } catch {
      warn(`${what}-Token von ${email} lässt sich nicht entschlüsseln — SETTINGS_KEY geändert?`)
      return null
    }
  }

  const tabOf = (board: StoredBoard): BoardTab => ({ id: board.id, name: board.name })

  async function chosen(email: string, requested: number | null): Promise<StoredBoard | null> {
    const mine = await links.get(key(email))
    for (const id of requested == null ? mine : [requested, ...mine]) {
      if (id === FILE_BOARD) return null
      const board = await boards.get(id)
      if (board) return board
    }
    return null
  }

  async function contextFor(email: string | null, requested: number | null = null): Promise<BoardContext> {
    if (!db || !email) return shared
    const loaded = await Promise.all([people.get(key(email)), chosen(email, requested)]).catch((error: unknown) => {
      warn(`Einstellungen von ${email} nicht lesbar: ${String(error)}`)
      return null
    })
    if (!loaded) return shared
    const [row, board] = loaded
    const personalGitlab = open(row?.gitlabToken ?? null, email, 'GitLab')
    const personalJira = open(row?.jiraToken ?? null, email, 'Jira')
    const config = board ? applySettings(base, board.settings) : base
    const id = board?.id ?? FILE_BOARD
    return {
      scope: personalGitlab || personalJira ? `${boardScope(id)}${userScope(email)}` : boardScope(id),
      board: board ? tabOf(board) : fileTab,
      config: personalGitlab ? readAs(config, email) : config,
      gitlabToken: personalGitlab ?? gitlabToken,
      jira: personalJira ? { token: personalJira, email } : jira,
    }
  }

  async function tabs(email: string | null): Promise<BoardTab[]> {
    if (!db || !email) return []
    const mine = await links.get(key(email))
    const found = await Promise.all(
      mine.map(async (id) => {
        if (id === FILE_BOARD) return fileTab
        const board = await boards.get(id)
        return board ? tabOf(board) : null
      }),
    )
    return found.filter((tab): tab is BoardTab => tab != null)
  }

  async function catalog(): Promise<BoardSummary[]> {
    const file = { ...fileTab, editable: false, users: db ? await usersOfFileBoard(db, FILE_BOARD) : 0 }
    if (!db) return [file]
    return [file, ...(await listBoards(db)).map((board) => ({ ...board, editable: true }))]
  }

  async function view(email: string | null): Promise<SettingsView> {
    const canSave = db != null && email != null
    const row = canSave ? await people.get(key(email!)) : null
    return {
      canSave,
      canStoreTokens: canSave && sealer != null,
      tokens: { gitlab: row?.gitlabToken != null, jira: row?.jiraToken != null },
      quiet: row?.quiet ?? false,
      boards: await catalog(),
      linked: canSave ? await links.get(key(email!)) : [],
    }
  }

  async function board(email: string | null, id: number): Promise<BoardView> {
    const summary = (await catalog()).find((entry) => entry.id === id)
    if (!summary) throw new Error(`Unbekanntes Board: ${id}`)
    if (id === FILE_BOARD) return { ...summary, settings: settingsOf(base, email != null) }
    const stored = await boards.get(id)
    if (!stored) throw new Error(`Unbekanntes Board: ${id}`)
    const settings = settingsOf(applySettings(base, stored.settings), email != null)
    return { ...summary, settings }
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
    const known = await catalog()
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
      }
      people.forget(key(email))
      await storePerson(store, email, next)
    }

    if (draft?.id != null) {
      await updateBoard(store, draft.id, draft.name, draft.settings, email)
      boards.forget(draft.id)
    } else if (draft) {
      wanted.push(await insertBoard(store, draft.name, draft.settings, email))
    }

    links.forget(key(email))
    await storeLinks(store, email, wanted)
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

  async function remove(email: string, id: number): Promise<SettingsView> {
    const store = requireDb()
    if (id === FILE_BOARD) throw new Error('Die Vorgabe kommt aus der Konfiguration und lässt sich nicht löschen')
    if (!(await boards.get(id))) throw new Error(`Unbekanntes Board: ${id}`)
    const others = await othersOn(store, id, email)
    if (others > 0) throw new Error(`Das Board steht noch bei ${others} weiteren Personen als Reiter`)
    await deleteBoard(store, id)
    boards.forget(id)
    links.clear()
    return view(email)
  }

  return { contextFor, tabs, view, board, save, remove }
}
