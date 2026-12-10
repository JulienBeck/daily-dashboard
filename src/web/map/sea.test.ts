import { describe, expect, it } from 'vitest'
import type { MapPayload } from '../../shared/map.js'
import { HEIGHT, layout, WIDTH } from './layout.js'
import { INNER, openWater } from './sea.js'

const chart: MapPayload = {
  title: 'Seekarte',
  islands: [
    { id: 'al', label: 'AL', x: 0.5, y: 0.5, size: 1.5, ports: [] },
    { id: 'ki', label: 'KI', x: 0.9, y: 0.3, size: 1, ports: [] },
  ],
  routes: [{ from: 'al', to: 'ki', via: 'REST', label: null }],
  problems: [],
}

describe('openWater', () => {
  const placed = layout(chart)

  it('finds room clear of islands and of the boxes kept free, one drawing after the other', () => {
    const legend = { x: 60, y: 700, w: 500, h: 240 }
    const [first, second] = openWater(placed, [legend], [
      { w: 200, h: 60 },
      { w: 60, h: 60 },
    ])

    for (const rect of [first, second]) {
      expect(rect).not.toBeNull()
      const centre = { x: rect!.x + rect!.w / 2, y: rect!.y + rect!.h / 2 }
      for (const island of placed.islands) expect(Math.hypot(centre.x - island.x, centre.y - island.y)).toBeGreaterThan(island.r * 1.35)
      const overlaps = (a: typeof legend, b: typeof legend) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
      expect(overlaps(rect!, legend)).toBe(false)
    }
    expect(first!.x < second!.x + second!.w && second!.x < first!.x + first!.w && first!.y < second!.y + second!.h && second!.y < first!.y + first!.h).toBe(false)
  })

  it('uses the whole width of a chart stretched to a wide window, inside its frame', () => {
    const wide = layout(chart, 2400)
    const [rect] = openWater(wide, [{ x: 0, y: 0, w: 1700, h: HEIGHT }], [{ w: 200, h: 60 }])

    expect(rect).not.toBeNull()
    expect(rect!.x).toBeGreaterThan(1700)
    expect(rect!.x + rect!.w).toBeLessThan(2400 - INNER)
  })

  it('skips a drawing there is no room for', () => {
    const everything = { x: 0, y: 0, w: WIDTH, h: HEIGHT }
    expect(openWater(placed, [everything], [{ w: 60, h: 60 }])).toEqual([null])
  })
})
