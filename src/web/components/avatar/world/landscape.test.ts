import { Color, type InstancedMesh, Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { grove } from './landscape.js'
import { lookFor } from './palette.js'
import { shared } from './paint.js'

const crownsOf = (season: 'spring' | 'summer' | 'autumn') => {
  const trees = grove(lookFor(season), shared(0))!
  return trees.getObjectByName('tree-crowns') as InstancedMesh
}

describe('grove', () => {
  it('leaves the trees out in winter', () => {
    expect(grove(lookFor('winter'), shared(1))).toBeNull()
  })

  it('lines the causeway with trees whose crowns rise above it', () => {
    const crowns = crownsOf('spring')
    const matrix = new Matrix4()
    const at = new Vector3()

    expect(crowns.count).toBeGreaterThan(20)
    for (let i = 0; i < crowns.count; i++) {
      crowns.getMatrixAt(i, matrix)
      at.setFromMatrixPosition(matrix)
      // the causeway starts at the terrace (about -0.3 m) and climbs to the gate
      expect(at.y).toBeGreaterThan(1.5)
    }
  })

  it('dresses the crowns in the season: blossom in spring, deep green in summer', () => {
    const colour = new Color()
    const hues = (season: 'spring' | 'summer') => {
      const crowns = crownsOf(season)
      return Array.from({ length: crowns.count }, (_, i) => {
        crowns.getColorAt(i, colour)
        return colour.getHSL({ h: 0, s: 0, l: 0 })
      })
    }

    const spring = hues('spring')
    const summer = hues('summer')
    // most spring crowns are pink or white, every summer crown is green
    expect(spring.filter(({ h, s, l }) => h > 0.85 || s < 0.1 || l > 0.9).length).toBeGreaterThan(spring.length * 0.6)
    expect(summer.every(({ h }) => h > 0.2 && h < 0.4)).toBe(true)
  })
})
