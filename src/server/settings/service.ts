import type { SettingsView, TokenChange } from '../../shared/settings.js'
import type { DashboardConfig } from '../config.js'
import type { Sql } from '../db.js'
import type { JiraCredentials } from '../jira.js'
import { applySettings, parseSettings, parseToken, settingsOf } from './overlay.js'
import type { Sealer } from './sealer.js'
import { loadSettings, type StoredSettings, storeSettings } from './store.js'

export interface BoardContext {
  scope: string
  config: DashboardConfig
  gitlabToken: string
  jira: JiraCredentials
}

export interface SettingsDeps {
  db: Sql | null
  sealer: Sealer | null
  base: DashboardConfig
  gitlabToken: string
  jira: JiraCredentials
  warn: (message: string) => void
}

export const scopeOf = (email: string) => `user:${email.trim().toLowerCase()}:`

export function createSettings({ db, sealer, base, gitlabToken, jira, warn }: SettingsDeps) {
  const shared: BoardContext = { scope: '', config: base, gitlabToken, jira }
  const remembered = new Map<string, Promise<StoredSettings | null>>()

  const stored = (email: string) => {
    const key = email.toLowerCase()
    let entry = remembered.get(key)
    if (!entry) {
      entry = loadSettings(db!, email)
      remembered.set(key, entry)
      entry.catch(() => remembered.delete(key))
    }
    return entry
  }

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

  async function contextFor(email: string | null): Promise<BoardContext> {
    if (!db || !email) return shared
    const row = await stored(email).catch((error: unknown) => {
      warn(`Einstellungen von ${email} nicht lesbar: ${String(error)}`)
      return null
    })
    if (!row) return shared
    const personalJira = open(row.jiraToken, email, 'Jira')
    return {
      scope: scopeOf(email),
      config: row.settings ? applySettings(base, row.settings) : base,
      gitlabToken: open(row.gitlabToken, email, 'GitLab') ?? gitlabToken,
      jira: personalJira ? { token: personalJira, email } : jira,
    }
  }

  async function view(email: string | null): Promise<SettingsView> {
    const row = db && email ? await stored(email) : null
    const canSave = db != null && email != null
    return {
      saved: row?.settings != null,
      canSave,
      canStoreTokens: canSave && sealer != null,
      tokens: { gitlab: row?.gitlabToken != null, jira: row?.jiraToken != null },
      settings: row?.settings ?? settingsOf(base, email != null),
    }
  }

  const sealed = (change: TokenChange, current: string | null, email: string): string | null => {
    if (change === undefined) return current
    if (change === null) return null
    if (!sealer) throw new Error('SETTINGS_KEY ist nicht gesetzt — persönliche Tokens lassen sich nicht speichern')
    return sealer.seal(change, email)
  }

  async function write(email: string, next: (current: StoredSettings) => StoredSettings): Promise<SettingsView> {
    if (!db) throw new Error('DATABASE_URL ist nicht gesetzt')
    const current = (await stored(email)) ?? { settings: null, gitlabToken: null, jiraToken: null }
    const updated = next(current)
    remembered.delete(email.toLowerCase())
    await storeSettings(db, email, updated)
    return view(email)
  }

  async function save(email: string, body: unknown): Promise<SettingsView> {
    const input = (body ?? {}) as { settings?: unknown; tokens?: { gitlab?: unknown; jira?: unknown } }
    const settings = parseSettings(input.settings)
    const gitlab = parseToken(input.tokens?.gitlab, 'Der GitLab-Token')
    const jiraToken = parseToken(input.tokens?.jira, 'Der Jira-Token')
    return write(email, (current) => ({
      settings,
      gitlabToken: sealed(gitlab, current.gitlabToken, email),
      jiraToken: sealed(jiraToken, current.jiraToken, email),
    }))
  }

  const reset = (email: string) => write(email, (current) => ({ ...current, settings: null }))

  return { contextFor, view, save, reset }
}

