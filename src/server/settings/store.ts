import type { BoardSettings } from '../../shared/settings.js'
import type { Sql } from '../db.js'

export interface StoredSettings {
  settings: BoardSettings | null
  gitlabToken: string | null
  jiraToken: string | null
}

const owner = (email: string) => email.trim().toLowerCase()

export async function loadSettings(db: Sql, email: string): Promise<StoredSettings | null> {
  const { rows } = await db.query<{ settings: BoardSettings | null; gitlab_token: string | null; jira_token: string | null }>(
    'select settings, gitlab_token, jira_token from user_settings where email = $1',
    [owner(email)],
  )
  const row = rows[0]
  return row ? { settings: row.settings, gitlabToken: row.gitlab_token, jiraToken: row.jira_token } : null
}

export async function storeSettings(db: Sql, email: string, stored: StoredSettings): Promise<void> {
  if (stored.settings == null && stored.gitlabToken == null && stored.jiraToken == null) {
    await db.query('delete from user_settings where email = $1', [owner(email)])
    return
  }
  await db.query(
    `insert into user_settings (email, settings, gitlab_token, jira_token, updated_at)
     values ($1, $2, $3, $4, now())
     on conflict (email) do update set
       settings = excluded.settings,
       gitlab_token = excluded.gitlab_token,
       jira_token = excluded.jira_token,
       updated_at = now()`,
    [owner(email), stored.settings == null ? null : JSON.stringify(stored.settings), stored.gitlabToken, stored.jiraToken],
  )
}
