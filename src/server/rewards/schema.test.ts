import { afterEach, describe, expect, it } from 'vitest'
import type { Db } from '../db.js'
import { emptyDb as fresh } from './memoryDb.js'
import { migrate, MIGRATIONS, type Migration } from './schema.js'

const opened: Db[] = []

function emptyDb(): Db {
  const db = fresh()
  opened.push(db)
  return db
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.close()))
})

const versions = async (db: Db) =>
  (await db.query<{ version: number }>('select version from schema_migration order by version')).rows.map(
    (row) => row.version,
  )

const columns = async (db: Db, table: string) =>
  (
    await db.query<{ column_name: string }>(
      'select column_name from information_schema.columns where table_name = $1',
      [table],
    )
  ).rows.map((row) => row.column_name)

describe('migrate', { timeout: 20_000 }, () => {
  it('builds an empty database up to the newest version', async () => {
    const db = emptyDb()

    expect(await migrate(db)).toEqual(MIGRATIONS.map((migration) => migration.version))

    expect(await versions(db)).toEqual(MIGRATIONS.map((migration) => migration.version))
    expect(await columns(db, 'player')).toContain('body')
  })

  it('runs every migration only once', async () => {
    const db = emptyDb()
    await migrate(db)

    expect(await migrate(db)).toEqual([])
  })

  it('takes over a database from before the versioning without losing a row', async () => {
    const db = emptyDb()
    for (const statement of MIGRATIONS[0]!.statements) await db.query(statement)
    await db.query(`insert into player (id, name, copper) values ('JIRAUSER1', 'Anna Berg', 9400)`)

    await migrate(db)

    expect((await db.query('select copper, body from player')).rows).toEqual([{ copper: 9400, body: 'male' }])
  })

  it('drops the experience of players, quests and shares but keeps their coins', async () => {
    const db = emptyDb()
    await migrate(db, MIGRATIONS.filter((migration) => migration.version <= 8))
    await db.query(`insert into player (id, name, experience, copper) values ('JIRAUSER1', 'Anna Berg', 450, 9400)`)
    await db.query(
      `insert into quest (key, title, web_url, difficulty, experience, copper, completed_at, due_at)
       values ('PRO-1', 'Quest', 'https://jira.test/browse/PRO-1', 'easy', 450, 9400, now(), now())`,
    )
    await db.query(`insert into share (quest_key, player_id, proposed, experience, copper) values ('PRO-1', 'JIRAUSER1', 1, 450, 9400)`)

    expect(await migrate(db)).toEqual([9])

    for (const table of ['player', 'quest', 'share']) {
      expect(await columns(db, table)).not.toContain('experience')
      expect(await columns(db, table)).toContain('copper')
    }
    expect((await db.query('select copper from player')).rows).toEqual([{ copper: 9400 }])
    expect((await db.query('select copper from quest')).rows).toEqual([{ copper: 9400 }])
    expect((await db.query('select copper from share')).rows).toEqual([{ copper: 9400 }])
  })

  it('turns every personal board into a shared one, linked as the only tab of its owner', async () => {
    const db = emptyDb()
    await migrate(db, MIGRATIONS.filter((migration) => migration.version <= 3))
    await db.query(
      `insert into user_settings (email, settings, gitlab_token) values
         ('carla@acme.test', '{"team":[{"name":"Carla"}]}', null),
         ('dora@acme.test', null, 'sealed')`,
    )

    await migrate(db)

    const boards = await db.query<{ id: string; name: string; settings: unknown; created_by: string }>(
      'select id, name, settings, created_by from board',
    )
    expect(boards.rows).toEqual([
      { id: expect.anything(), name: 'carla', settings: { team: [{ name: 'Carla' }] }, created_by: 'carla@acme.test' },
    ])
    expect((await db.query('select email, board_id, position from user_board')).rows).toEqual([
      { email: 'carla@acme.test', board_id: boards.rows[0]!.id, position: 0 },
    ])
    expect((await db.query('select gitlab_token from user_settings where email = $1', ['dora@acme.test'])).rows).toEqual([
      { gitlab_token: 'sealed' },
    ])
  })

  it('keeps every tab chosen before the team tabs as one picked by hand', async () => {
    const db = emptyDb()
    await migrate(db, MIGRATIONS.filter((migration) => migration.version <= 5))
    await db.query(`insert into user_board (email, board_id, position) values ('carla@acme.test', 5, 0)`)

    await migrate(db)

    expect((await db.query('select manual, hidden from user_board')).rows).toEqual([{ manual: true, hidden: false }])
  })

  it('hands the one theme name of before to every board, the file board included', async () => {
    const db = emptyDb()
    await migrate(db, MIGRATIONS.filter((migration) => migration.version <= 6))
    const { rows } = await db.query<{ id: string }>(
      `insert into board (name, settings, created_by, updated_by) values ('AI', '{}', 'a', 'a'), ('CLM', '{}', 'a', 'a') returning id`,
    )
    await db.query(`insert into setting (key, value) values ('theme.name', 'Mandanten'), ('other', 'bleibt')`)

    await migrate(db)

    expect((await db.query('select key, value from setting order by key')).rows).toEqual([
      { key: 'other', value: 'bleibt' },
      { key: 'theme.name:0', value: 'Mandanten' },
      ...rows.map((row) => ({ key: `theme.name:${row.id}`, value: 'Mandanten' })),
    ])
  })

  it('accepts only the two body types', async () => {
    const db = emptyDb()
    await migrate(db)

    await expect(db.query(`insert into player (id, name, body) values ('x', 'X', 'troll')`)).rejects.toThrow()
  })

  it('runs the migrations in version order, whatever order they are listed in', async () => {
    const db = emptyDb()
    const later: Migration = { version: 11, name: 'later', statements: ['alter table first add column b int'] }
    const first: Migration = { version: 10, name: 'first', statements: ['create table first (a int)'] }

    expect(await migrate(db, [later, first])).toEqual([10, 11])
  })

  it('leaves no trace of a migration that fails halfway', async () => {
    const db = emptyDb()
    const broken: Migration = {
      version: 10,
      name: 'broken',
      statements: ['create table half (a int)', 'select * from missing'],
    }

    await expect(migrate(db, [broken])).rejects.toThrow()

    expect(await versions(db)).toEqual([])
    expect(await columns(db, 'half')).toEqual([])
  })
})
