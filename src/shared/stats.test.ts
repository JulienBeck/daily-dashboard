import { describe, expect, it } from 'vitest'
import { itemById } from './avatar.js'
import { baseStats, bonusStats, STATS } from './stats.js'

describe('baseStats', () => {
  it('starts every stat at ten and adds one per level', () => {
    expect(baseStats(1)).toEqual({ stamina: 10, strength: 10, agility: 10, intellect: 10, spirit: 10 })
    expect(baseStats(10)).toEqual({ stamina: 19, strength: 19, agility: 19, intellect: 19, spirit: 19 })
  })

  it('never drops below the first level', () => {
    expect(baseStats(0).stamina).toBe(10)
    expect(baseStats(3.9).stamina).toBe(12)
  })
})

describe('bonusStats', () => {
  it('adds up what the worn items grant', () => {
    expect(bonusStats([itemById('iron-helm'), itemById('steel-pauldrons'), itemById('steel-gauntlets'), itemById('wool-hood')])).toEqual({
      stamina: 0,
      strength: 2,
      agility: 0,
      intellect: 1,
      spirit: 0,
    })
  })

  it('grants nothing without items', () => {
    expect(Object.values(bonusStats([undefined]))).toEqual(STATS.map(() => 0))
  })
})
