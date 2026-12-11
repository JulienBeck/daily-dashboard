import type { BoardSettings } from '../../shared/settings.js'
import type { Db, Sql } from '../db.js'

export interface StoredPerson {
  gitlabToken: string | null
  jiraToken: string | null
  quiet: boolean
}

export interface StoredBoard {
  id: number
  name: string
  settings: BoardSettings
}

const owner = (email: string) => email.trim().toLowerCase()

export async function loadPerson(db: Sql, email: string): Promise<StoredPerson | null> {
  const { rows } = await db.query<{ gitlab_token: string | null; jira_token: string | null; quiet: boolean }>(
    'select gitlab_token, jira_token, quiet from user_settings where email = $1',
    [owner(email)],
  )
  const row = rows[0]
  return row ? { gitlabToken: row.gitlab_token, jiraToken: row.jira_token, quiet: row.quiet } : null
}

export async function storePerson(db: Sql, email: string, person: StoredPerson): Promise<void> {
  if (person.gitlabToken == null && person.jiraToken == null && !person.quiet) {
    await db.query('delete from user_settings where email = $1', [owner(email)])
    return
  }
  await db.query(
    `insert into user_settings (email, gitlab_token, jira_token, quiet, updated_at)
     values ($1, $2, $3, $4, now())
     on conflict (email) do update set
       gitlab_token = excluded.gitlab_token,
       jira_token = excluded.jira_token,
       quiet = excluded.quiet,
       updated_at = now()`,
    [owner(email), person.gitlabToken, person.jiraToken, person.quiet],
  )
}

export async function listBoards(db: Sql): Promise<{ id: number; name: string; users: number }[]> {
  const { rows } = await db.query<{ id: string; name: string; users: string }>(
    `select b.id, b.name, count(u.email) as users
       from board b left join user_board u on u.board_id = b.id
      group by b.id, b.name
      order by lower(b.name), b.id`,
  )
  return rows.map((row) => ({ id: Number(row.id), name: row.name, users: Number(row.users) }))
}

export async function usersOfFileBoard(db: Sql, fileBoard: number): Promise<number> {
  const { rows } = await db.query<{ users: string }>('select count(*) as users from user_board where board_id = $1', [
    fileBoard,
  ])
  return Number(rows[0]?.users ?? 0)
}

export async function loadBoard(db: Sql, id: number): Promise<StoredBoard | null> {
  const { rows } = await db.query<{ id: string; name: string; settings: BoardSettings }>(
    'select id, name, settings from board where id = $1',
    [id],
  )
  const row = rows[0]
  return row ? { id: Number(row.id), name: row.name, settings: row.settings } : null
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

export async function othersOn(db: Sql, id: number, email: string): Promise<number> {
  const { rows } = await db.query<{ users: string }>(
    'select count(*) as users from user_board where board_id = $1 and email <> $2',
    [id, owner(email)],
  )
  return Number(rows[0]?.users ?? 0)
}

export async function loadLinks(db: Sql, email: string): Promise<number[]> {
  const { rows } = await db.query<{ board_id: string }>(
    'select board_id from user_board where email = $1 order by position',
    [owner(email)],
  )
  return rows.map((row) => Number(row.board_id))
}

export async function storeLinks(db: Db, email: string, ids: readonly number[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('delete from user_board where email = $1', [owner(email)])
    for (const [position, id] of ids.entries()) {
      await tx.query('insert into user_board (email, board_id, position) values ($1, $2, $3)', [owner(email), id, position])
    }
  })
}
