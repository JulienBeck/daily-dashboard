import type { Sql } from './db.js'

const keyOf = (board: number) => `theme.name:${board}`
export const THEME_NAME_MAX = 80

export function parseThemeName(raw: unknown): string | null {
  if (raw == null) return null
  if (typeof raw !== 'string') throw new Error('Der Theme-Name muss Text sein')
  const name = raw.trim()
  if (name.length > THEME_NAME_MAX) throw new Error(`Der Theme-Name ist länger als ${THEME_NAME_MAX} Zeichen`)
  return name || null
}

export async function storedThemeName(db: Sql, board: number): Promise<string | null> {
  const { rows } = await db.query<{ value: string }>('select value from setting where key = $1', [keyOf(board)])
  return rows[0]?.value ?? null
}

export async function currentThemeName(
  db: Sql | null,
  board: number,
  configured: string | null,
  warn: (error: unknown) => void,
): Promise<string | null> {
  if (!db) return configured
  const stored = await storedThemeName(db, board).catch((error: unknown) => {
    warn(error)
    return null
  })
  return stored ?? configured
}

export async function storeThemeName(db: Sql, board: number, name: string | null): Promise<void> {
  if (name == null) {
    await db.query('delete from setting where key = $1', [keyOf(board)])
    return
  }
  await db.query(
    'insert into setting (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value',
    [keyOf(board), name],
  )
}
