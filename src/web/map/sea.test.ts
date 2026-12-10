import { describe, expect, it } from 'vitest'
import type { MapPayload } from '../../shared/map.js'
import { HEIGHT, layout, WIDTH } from './layout.js'
import { INNER, openWater, quietestEdge } from './sea.js'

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

describe('quietestEdge', () => {
  const size = { w: 300, h: 160 }
  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

  it('sets the legend along the top or bottom edge where it covers no island', () => {
    const crowded = layout({
      ...chart,
      islands: [0, 0.25, 0.5, 0.75, 1].map((x) => ({ id: `shore${x}`, label: 'S', x, y: 1, size: 1.5, ports: [] })),
      routes: [],
    })
    const legend = quietestEdge(crowded, [], size)

    expect(legend.y).toBeLessThan(HEIGHT / 2)
    for (const island of crowded.islands) {
      const dx = Math.max(legend.x - island.x, 0, island.x - legend.x - legend.w)
      const dy = Math.max(legend.y - island.y, 0, island.y - legend.y - legend.h)
      expect(Math.hypot(dx, dy)).toBeGreaterThan(island.r)
    }
  })

  it('stays out of the boxes kept for the title and the wind rose', () => {
    const kept = [
      { x: 0, y: 0, w: WIDTH, h: 300 },
      { x: 0, y: 600, w: 900, h: 400 },
    ]
    const legend = quietestEdge(layout({ ...chart, islands: [], routes: [] }), kept, size)

    for (const box of kept) expect(overlaps(legend, box)).toBe(false)
  })
})
