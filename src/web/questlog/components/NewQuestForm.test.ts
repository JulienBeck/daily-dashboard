import { describe, expect, it } from 'vitest'
import { rowsFor } from './NewQuestForm'

describe('rowsFor', () => {
  it('keeps five rows for a short note', () => {
    expect(rowsFor('')).toBe(5)
    expect(rowsFor('eins\nzwei')).toBe(5)
  })

  it('grows with a drafted text, one row of air below it', () => {
    expect(rowsFor(Array.from({ length: 9 }, () => 'x').join('\n'))).toBe(10)
  })

  it('stops growing at eighteen rows and lets the field scroll', () => {
    expect(rowsFor(Array.from({ length: 40 }, () => 'x').join('\n'))).toBe(18)
  })
})
