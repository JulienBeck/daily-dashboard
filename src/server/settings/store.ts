import type { BoardSettings, Prefs } from '../../shared/settings.js'
import type { Db, Sql } from '../db.js'

export interface StoredPerson {
  gitlabToken: string | null
  jiraToken: string | null
  quiet: boolean
  prefs: Prefs
}

export interface StoredBoard {
  id: number
  name: string
  settings: BoardSettings
}

const owner = (email: string) => email.trim().toLowerCase()

export async function loadPerson(db: Sql, email: string): Promise<StoredPerson | null> {
  const { rows } = await db.query<{ gitlab_token: string | null; jira_token: string | null; quiet: boolean; prefs: Prefs }>(
    'select gitlab_token, jira_token, quiet, prefs from user_settings where email = $1',
    [owner(email)],
  )
  const row = rows[0]
  return row ? { gitlabToken: row.gitlab_token, jiraToken: row.jira_token, quiet: row.quiet, prefs: row.prefs } : null
}

export async function storePerson(db: Sql, email: string, person: StoredPerson): Promise<void> {
  if (person.gitlabToken == null && person.jiraToken == null && !person.quiet && Object.keys(person.prefs).length === 0) {
    await db.query('delete from user_settings where email = $1', [owner(email)])
    return
  }
  await db.query(
    `insert into user_settings (email, gitlab_token, jira_token, quiet, prefs, updated_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (email) do update set
       gitlab_token = excluded.gitlab_token,
       jira_token = excluded.jira_token,
       quiet = excluded.quiet,
       prefs = excluded.prefs,
       updated_at = now()`,
    [owner(email), person.gitlabToken, person.jiraToken, person.quiet, JSON.stringify(person.prefs)],
  )
}

export async function loadHiddenCommits(db: Sql): Promise<string[]> {
  const { rows } = await db.query<{ email: string }>(`select email from user_settings where prefs->>'hideCommits' = 'true'`)
  return rows.map((row) => row.email)
}

export async function loadBoards(db: Sql): Promise<StoredBoard[]> {
  const { rows } = await db.query<{ id: string; name: string; settings: BoardSettings }>(
    'select id, name, settings from board order by lower(name), id',
  )
  return rows.map((row) => ({ id: Number(row.id), name: row.name, settings: row.settings }))
}

export async function insertBoard(db: Sql, name: string, settings: BoardSettings, email: string): Promise<number> {
  const { rows } = await db.query<{ id: string }>(
    `insert into board (name, settings, created_by, updated_by) values ($1, $2, $3, $3) returning id`,
    [name, JSON.stringify(settings), owner(email)],
  )
  return Number(rows[0]!.id)
}

export async function updateBoard(db: Sql, id: number, name: string, settings: BoardSettings, email: string): Promise<void> {
  await db.query(
    'update board set name = $2, settings = $3, updated_by = $4, updated_at = now() where id = $1',
    [id, name, JSON.stringify(settings), owner(email)],
  )
}

export async function deleteBoard(db: Db, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('delete from user_board where board_id = $1', [id])
    await tx.query('delete from board where id = $1', [id])
  })
}

export interface LinkRow {
  boardId: number
  manual: boolean
  hidden: boolean
}

export async function loadLinks(db: Sql, email: string): Promise<LinkRow[]> {
  const { rows } = await db.query<{ board_id: string; manual: boolean; hidden: boolean }>(
    'select board_id, manual, hidden from user_board where email = $1 order by position',
    [owner(email)],
  )
  return rows.map((row) => ({ boardId: Number(row.board_id), manual: row.manual, hidden: row.hidden }))
}

export async function loadAllLinks(db: Sql): Promise<(LinkRow & { email: string })[]> {
  const { rows } = await db.query<{ email: string; board_id: string; manual: boolean; hidden: boolean }>(
    'select email, board_id, manual, hidden from user_board',
  )
  return rows.map((row) => ({ email: row.email, boardId: Number(row.board_id), manual: row.manual, hidden: row.hidden }))
}

export async function storeLinks(db: Db, email: string, links: readonly LinkRow[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('delete from user_board where email = $1', [owner(email)])
    for (const [position, link] of links.entries()) {
      await tx.query('insert into user_board (email, board_id, position, manual, hidden) values ($1, $2, $3, $4, $5)', [
        owner(email),
        link.boardId,
        position,
        link.manual,
        link.hidden,
      ])
    }
  })
}
