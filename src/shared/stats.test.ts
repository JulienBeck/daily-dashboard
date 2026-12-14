import { describe, expect, it } from 'vitest'
import { itemById } from './avatar.js'
import { baseStats, bonusStats, STATS } from './stats.js'

describe('baseStats', () => {
  it('starts every stat at ten for everybody', () => {
    expect(baseStats()).toEqual({ stamina: 10, strength: 10, agility: 10, intellect: 10, spirit: 10 })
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
