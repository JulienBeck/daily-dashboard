import { describe, expect, it } from 'vitest'
import { neededFor, progressOf } from './level.js'

describe('neededFor', () => {
  it('asks a thousand for the first level and 250 more for every next one', () => {
    expect(neededFor(1)).toBe(1000)
    expect(neededFor(2)).toBe(1250)
    expect(neededFor(9)).toBe(3000)
  })
})

describe('progressOf', () => {
  it('starts a new player on level one with nothing gathered', () => {
    expect(progressOf(0)).toEqual({ level: 1, into: 0, needed: 1000 })
  })

  it('reaches the next level exactly at its threshold', () => {
    expect(progressOf(999)).toEqual({ level: 1, into: 999, needed: 1000 })
    expect(progressOf(1000)).toEqual({ level: 2, into: 0, needed: 1250 })
    expect(progressOf(2250)).toEqual({ level: 3, into: 0, needed: 1500 })
  })

  it('counts what is left beyond the last threshold', () => {
    expect(progressOf(18450)).toEqual({ level: 10, into: 450, needed: 3250 })
  })

  it('reads negative or broken values as nothing', () => {
    expect(progressOf(-5)).toEqual({ level: 1, into: 0, needed: 1000 })
    expect(progressOf(1000.9)).toEqual({ level: 2, into: 0, needed: 1250 })
  })
})
