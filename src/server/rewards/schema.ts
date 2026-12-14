import type { Db } from '../db.js'

const BASELINE = [
  `create table if not exists player (
    id text primary key,
    name text not null,
    experience bigint not null default 0,
    copper bigint not null default 0,
    opened_at timestamptz
  )`,
  `create table if not exists quest (
    key text primary key,
    title text not null,
    web_url text not null,
    difficulty text not null,
    experience integer not null,
    copper bigint not null,
    giver_id text,
    giver_name text,
    completed_at timestamptz not null,
    due_at timestamptz not null,
    distributed_at timestamptz,
    distributed_by text
  )`,
  `create table if not exists share (
    quest_key text not null references quest (key) on delete cascade,
    player_id text not null references player (id),
    proposed double precision not null,
    experience integer,
    copper bigint,
    primary key (quest_key, player_id)
  )`,
  `create table if not exists message (
    id bigserial primary key,
    recipient_id text not null,
    kind text not null,
    quest_key text references quest (key) on delete cascade,
    created_at timestamptz not null default now(),
    read_at timestamptz,
    done_at timestamptz
  )`,
  `create index if not exists message_recipient on message (recipient_id, done_at)`,
  `create index if not exists quest_due on quest (due_at) where distributed_at is null`,
  `create table if not exists setting (
    key text primary key,
    value text not null
  )`,
  `alter table player add column if not exists outfitted_at timestamptz`,
  `create table if not exists inventory (
    player_id text not null references player (id),
    item_id text not null,
    equipped boolean not null default false,
    acquired_at timestamptz not null default now(),
    primary key (player_id, item_id)
  )`,
]

export interface Migration {
  version: number
  name: string
  statements: readonly string[]
}

export const MIGRATIONS: readonly Migration[] = [
  { version: 1, name: 'baseline', statements: BASELINE },
  {
    version: 2,
    name: 'player body',
    statements: [
      `alter table player add column if not exists body text not null default 'male'
         check (body in ('male', 'female'))`,
    ],
  },
  {
    version: 3,
    name: 'user settings',
    statements: [
      `create table if not exists user_settings (
        email text primary key,
        settings jsonb,
        gitlab_token text,
        jira_token text,
        updated_at timestamptz not null default now()
      )`,
    ],
  },
  {
    version: 4,
    name: 'shared boards',
    statements: [
      `create table if not exists board (
        id bigserial primary key,
        name text not null,
        settings jsonb not null,
        created_by text not null,
        updated_by text not null,
        updated_at timestamptz not null default now()
      )`,
      `create table if not exists user_board (
        email text not null,
        board_id bigint not null,
        position integer not null,
        primary key (email, board_id)
      )`,
      `with moved as (
        insert into board (name, settings, created_by, updated_by)
        select split_part(email, '@', 1), settings, email, email
          from user_settings where settings is not null
        returning id, created_by
      )
      insert into user_board (email, board_id, position) select created_by, id, 0 from moved`,
    ],
  },
  {
    version: 5,
    name: 'quiet settings',
    statements: [`alter table user_settings add column if not exists quiet boolean not null default false`],
  },
  {
    version: 6,
    name: 'automatic tabs',
    statements: [
      `alter table user_board add column if not exists manual boolean not null default true`,
      `alter table user_board add column if not exists hidden boolean not null default false`,
    ],
  },
  {
    version: 7,
    name: 'theme per board',
    statements: [
      `insert into setting (key, value)
       select 'theme.name:' || boards.id, setting.value
         from setting cross join (select 0::bigint as id union all select id from board) boards
        where setting.key = 'theme.name'
       on conflict (key) do nothing`,
      `delete from setting where key = 'theme.name'`,
    ],
  },
  {
    version: 8,
    name: 'personal preferences',
    statements: [`alter table user_settings add column if not exists prefs jsonb not null default '{}'`],
  },
  {
    version: 9,
    name: 'drop experience',
    statements: [
      `alter table player drop column if exists experience`,
      `alter table quest drop column if exists experience`,
      `alter table share drop column if exists experience`,
    ],
  },
]

const LOCK = 7_420_001

export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<number[]> {
  await db.query(
    `create table if not exists schema_migration (
      version integer primary key,
      name text not null,
      applied_at timestamptz not null default now()
    )`,
  )
  const applied: number[] = []
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    const ran = await db.transaction(async (tx) => {
      await tx.query('select pg_advisory_xact_lock($1)', [LOCK])
      const { rows } = await tx.query('select 1 from schema_migration where version = $1', [migration.version])
      if (rows.length > 0) return false
      for (const statement of migration.statements) await tx.query(statement)
      await tx.query('insert into schema_migration (version, name) values ($1, $2)', [
        migration.version,
        migration.name,
      ])
      return true
    })
    if (ran) applied.push(migration.version)
  }
  return applied
}
