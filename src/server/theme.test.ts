import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Db, Sql } from './db.js'
import { memoryDb } from './rewards/memoryDb.js'
import { currentThemeName, parseThemeName, storedThemeName, storeThemeName, THEME_NAME_MAX } from './theme.js'

describe('parseThemeName', () => {
  it('trims the name', () => {
    expect(parseThemeName('  Winter: Mandanten ')).toBe('Winter: Mandanten')
  })

  it('reads an empty or missing name as a reset to the config', () => {
    expect(parseThemeName('   ')).toBeNull()
    expect(parseThemeName(null)).toBeNull()
    expect(parseThemeName(undefined)).toBeNull()
  })

  it('refuses anything but text', () => {
    expect(() => parseThemeName(42)).toThrow('Text')
  })

  it('refuses a name that would not fit the header', () => {
    expect(parseThemeName('x'.repeat(THEME_NAME_MAX))).toHaveLength(THEME_NAME_MAX)
    expect(() => parseThemeName('x'.repeat(THEME_NAME_MAX + 1))).toThrow(String(THEME_NAME_MAX))
  })
})

describe('stored theme name', () => {
  let db: Db

  beforeAll(async () => {
    db = await memoryDb()
  })

  afterAll(() => db.close())

  beforeEach(async () => {
    await db.query('delete from setting')
  })

  it('has none until someone names the theme', async () => {
    expect(await storedThemeName(db, 3)).toBeNull()
  })

  it('keeps the last name written', async () => {
    await storeThemeName(db, 3, 'Herbst')
    await storeThemeName(db, 3, 'Winter')

    expect(await storedThemeName(db, 3)).toBe('Winter')
  })

  it('keeps a name to the board it was set on', async () => {
    await storeThemeName(db, 3, 'Mandanten')
    await storeThemeName(db, 0, 'Vorgabe')

    expect(await storedThemeName(db, 3)).toBe('Mandanten')
    expect(await storedThemeName(db, 0)).toBe('Vorgabe')
    expect(await storedThemeName(db, 4)).toBeNull()
  })

  it('forgets the name on reset', async () => {
    await storeThemeName(db, 3, 'Winter')
    await storeThemeName(db, 3, null)

    expect(await storedThemeName(db, 3)).toBeNull()
  })

  it('leaves other settings and boards alone', async () => {
    await db.query("insert into setting (key, value) values ('other', 'bleibt')")
    await storeThemeName(db, 4, 'auch')
    await storeThemeName(db, 3, 'Winter')
    await storeThemeName(db, 3, null)

    expect((await db.query('select value from setting order by value')).rows).toEqual([{ value: 'auch' }, { value: 'bleibt' }])
  })
})

describe('currentThemeName', () => {
  const quiet = () => undefined

  it('uses the config when there is no database', async () => {
    expect(await currentThemeName(null, 0, 'Aus der Konfig', quiet)).toBe('Aus der Konfig')
  })

  it('lets a name set on the board win over the config', async () => {
    const db = await memoryDb()
    expect(await currentThemeName(db, 0, 'Aus der Konfig', quiet)).toBe('Aus der Konfig')
    await storeThemeName(db, 0, 'Aus dem Board')
    expect(await currentThemeName(db, 0, 'Aus der Konfig', quiet)).toBe('Aus dem Board')
    expect(await currentThemeName(db, 5, null, quiet)).toBeNull()
    await db.close()
  })

  it('falls back to the config and reports it when the database fails', async () => {
    const warn = vi.fn()
    const broken: Sql = { query: () => Promise.reject(new Error('weg')) }
    expect(await currentThemeName(broken, 0, 'Aus der Konfig', warn)).toBe('Aus der Konfig')
    expect(warn).toHaveBeenCalledWith(new Error('weg'))
  })
})
