import type { Sql } from './db.js'

const KEY = 'theme.name'
export const THEME_NAME_MAX = 80

export function parseThemeName(raw: unknown): string | null {
  if (raw == null) return null
  if (typeof raw !== 'string') throw new Error('Der Theme-Name muss Text sein')
  const name = raw.trim()
  if (name.length > THEME_NAME_MAX) throw new Error(`Der Theme-Name ist länger als ${THEME_NAME_MAX} Zeichen`)
  return name || null
}

export async function storedThemeName(db: Sql): Promise<string | null> {
  const { rows } = await db.query<{ value: string }>('select value from setting where key = $1', [KEY])
  return rows[0]?.value ?? null
}

export async function currentThemeName(
  db: Sql | null,
  configured: string | null,
  warn: (error: unknown) => void,
): Promise<string | null> {
  if (!db) return configured
  const stored = await storedThemeName(db).catch((error: unknown) => {
    warn(error)
    return null
  })
  return stored ?? configured
}

export async function storeThemeName(db: Sql, name: string | null): Promise<void> {
  if (name == null) {
    await db.query('delete from setting where key = $1', [KEY])
    return
  }
  await db.query(
    'insert into setting (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value',
    [KEY, name],
  )
}
