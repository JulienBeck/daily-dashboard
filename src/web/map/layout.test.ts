import { describe, expect, it } from 'vitest'
import type { MapPayload } from '../../shared/map.js'
import { harbourFor, shipFor } from '../../shared/map.js'
import { BASE_RADIUS, HEIGHT, LANE_GAP, labelSize, layout, MARGIN, radiusAt, samplePath, SEA_GAP, WIDTH } from './layout.js'

const island = (id: string, over: Partial<MapPayload['islands'][number]> = {}) => ({
  id,
  label: id.toUpperCase(),
  x: null,
  y: null,
  size: 1,
  ports: [],
  ...over,
})

const route = (from: string, to: string, via: string) => ({ from, to, via, label: null })

const chart: MapPayload = {
  title: 'Seekarte',
  islands: [
    island('al', { x: 0.5, y: 0.5, size: 1.5, ports: ['REST', 'GraphQL', 'Advanced Connector'] }),
    island('clm', { x: 0.1, y: 0.2 }),
    island('ki', { x: 0.9, y: 0.3, ports: ['REST'] }),
    island('chat', { x: 0.9, y: 0.9 }),
  ],
  routes: [route('clm', 'al', 'Advanced Connector'), route('al', 'ki', 'REST'), route('chat', 'ki', 'REST'), route('ki', 'al', 'MCP')],
  problems: [],
}

const coastGap = (path: string, islands: ReturnType<typeof layout>['islands']) => {
  const points = samplePath(path, 400)
  const ends = [points[0]!, points.at(-1)!]
  return Math.min(
    ...points
      .filter((p) => ends.every((end) => Math.hypot(p.x - end.x, p.y - end.y) >= 14))
      .flatMap((p) => islands.map((entry) => Math.hypot(p.x - entry.x, p.y - entry.y) - radiusAt(entry, Math.atan2(p.y - entry.y, p.x - entry.x)))),
  )
}

const start = (path: string) => path.match(/^M(-?[\d.]+) (-?[\d.]+)/)!.slice(1).map(Number)
const end = (path: string) => path.match(/(-?[\d.]+) (-?[\d.]+)$/)!.slice(1).map(Number)

describe('shipFor', () => {
  it('gives every interface its own kind of ship', () => {
    expect(shipFor('REST')).toBe('sloop')
    expect(shipFor('graphql')).toBe('galleon')
    expect(shipFor(' Advanced Connector ')).toBe('steamer')
    expect(shipFor('MCP')).toBe('automaton')
    expect(shipFor('JDBC')).toBe('cog')
  })
})

describe('harbourFor', () => {
  it('builds every interface a harbour of its own shape', () => {
    expect(harbourFor('REST')).toBe('jetty')
    expect(harbourFor('graphql')).toBe('crane')
    expect(harbourFor(' Advanced Connector ')).toBe('quay')
    expect(harbourFor('MCP')).toBe('beacon')
    expect(harbourFor('JDBC')).toBe('warehouse')
    expect(harbourFor('Storage')).toBe('warehouse')
    expect(harbourFor('HTTP')).toBe('anchorage')
  })
})

describe('layout', () => {
  const placed = layout(chart)

  it('draws the same chart twice for the same config', () => {
    expect(layout(chart)).toEqual(placed)
  })

  it('puts configured islands where the config says, inside the margins', () => {
    const al = placed.islands.find((entry) => entry.id === 'al')!
    expect(al).toMatchObject({ x: WIDTH / 2, y: HEIGHT / 2, r: BASE_RADIUS * 1.5, label: 'AL' })
    const clm = placed.islands.find((entry) => entry.id === 'clm')!
    expect(clm.x).toBeCloseTo(MARGIN + 0.1 * (WIDTH - 2 * MARGIN))
  })

  it('gives islands a coast of their own instead of a circle', () => {
    const [a, b] = placed.islands
    expect(a!.coast).not.toBe(b!.coast)
    const radii = Array.from({ length: 12 }, (_, i) => radiusAt(a!, (i / 12) * Math.PI * 2))
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(a!.r * 0.1)
  })

  it('opens a harbour for every interface an island offers or uses', () => {
    const ports = (id: string) => placed.harbours.filter((entry) => entry.island === id).map((entry) => entry.protocol).sort()
    expect(ports('al')).toEqual(['Advanced Connector', 'GraphQL', 'MCP', 'REST'])
    expect(ports('clm')).toEqual(['Advanced Connector'])
    expect(ports('chat')).toEqual(['REST'])
  })

  it('keeps the harbours of one island apart', () => {
    const al = placed.harbours.filter((entry) => entry.island === 'al')
    for (const a of al) {
      for (const b of al) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(30)
      }
    }
  })

  it('turns a harbour towards the islands it trades with', () => {
    const facing = (id: string, partner: string) => {
      const harbour = placed.harbours.find((entry) => entry.island === id)!
      const home = placed.islands.find((entry) => entry.id === id)!
      const other = placed.islands.find((entry) => entry.id === partner)!
      const out = { x: harbour.x - home.x, y: harbour.y - home.y }
      const to = { x: other.x - home.x, y: other.y - home.y }
      return (out.x * to.x + out.y * to.y) / (Math.hypot(out.x, out.y) * Math.hypot(to.x, to.y))
    }
    expect(facing('chat', 'ki')).toBeGreaterThan(0.9)
    expect(facing('clm', 'al')).toBeGreaterThan(0.9)
  })

  it('runs every route from the harbour of its interface on one island to the same harbour on the other', () => {
    for (const entry of placed.routes) {
      const a = placed.harbours.find((h) => h.island === entry.from && h.protocol === entry.via)!
      const b = placed.harbours.find((h) => h.island === entry.to && h.protocol === entry.via)!
      expect(start(entry.path)).toEqual([a.x, a.y])
      expect(end(entry.path)).toEqual([b.x, b.y])
    }
  })

  it('sends the ship of its interface along each route', () => {
    expect(placed.routes.map((entry) => entry.ship)).toEqual(['steamer', 'sloop', 'sloop', 'automaton'])
  })

  it('bends two routes between the same islands to opposite sides', () => {
    const [there, back] = [placed.routes[1]!, placed.routes[3]!]
    const side = (entry: typeof there) => {
      const [ax, ay] = start(entry.path)
      const [bx, by] = end(entry.path)
      return Math.sign((bx! - ax!) * (entry.mid.y - ay!) - (by! - ay!) * (entry.mid.x - ax!))
    }
    const flip = (entry: typeof there) => (entry.from === 'al' ? 1 : -1)
    expect(side(there) * flip(there)).not.toBe(side(back) * flip(back))
  })

  it('keeps ships upright on routes that sail west', () => {
    const westward = placed.routes.find((entry) => entry.from === 'ki' && entry.to === 'al')!
    const eastward = placed.routes.find((entry) => entry.from === 'al' && entry.to === 'ki')!
    expect(westward.upsideDown).toBe(true)
    expect(eastward.upsideDown).toBe(false)
  })

  it('lays out islands without positions around the busiest one in the middle', () => {
    const loose = layout({
      ...chart,
      islands: [...chart.islands].reverse().map((entry) => ({ ...entry, x: null, y: null })),
      routes: [...chart.routes, route('chat', 'al', 'REST')],
    })
    const hub = loose.islands.find((entry) => entry.id === 'al')!
    expect(distance(hub, { x: WIDTH / 2, y: HEIGHT / 2 })).toBeLessThan(20)
    for (const entry of loose.islands) {
      expect(entry.x).toBeGreaterThanOrEqual(MARGIN)
      expect(entry.x).toBeLessThanOrEqual(WIDTH - MARGIN)
      expect(entry.y).toBeGreaterThanOrEqual(MARGIN)
      expect(entry.y).toBeLessThanOrEqual(HEIGHT - MARGIN)
    }
    const others = loose.islands.filter((entry) => entry.id !== 'al')
    expect(new Set(others.map((entry) => `${Math.round(entry.x)}:${Math.round(entry.y)}`)).size).toBe(others.length)
  })

  it('lists each interface once for the legend', () => {
    expect(placed.protocols).toEqual(['REST', 'GraphQL', 'Advanced Connector', 'MCP'])
  })

  const points = (path: string) => {
    const n = (path.match(/-?[\d.]+/g) ?? []).map(Number)
    return Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[2 * i]!, y: n[2 * i + 1]! }))
  }
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

  it('rings every coast with ripple lines that lie further out one after the other', () => {
    for (const entry of placed.islands) {
      const reach = entry.shoals.map((shoal) => Math.min(...points(shoal).map((p) => distance(p, entry))))
      expect(reach).toHaveLength(4)
      reach.slice(1).forEach((r, i) => expect(r).toBeGreaterThan(reach[i]!))
      expect(reach[0]).toBeGreaterThan(Math.min(...points(entry.coast).map((p) => distance(p, entry))))
    }
  })

  it('draws mountains and trees inland, never under the name of the island', () => {
    for (const entry of placed.islands) {
      expect(entry.features.length).toBeGreaterThan(3)
      for (const feature of entry.features) {
        const angle = Math.atan2(feature.y - entry.y, feature.x - entry.x)
        expect(distance(feature, entry)).toBeLessThan(radiusAt(entry, angle))
        const underName = Math.abs(feature.x - entry.x) < entry.label.length * 5 && Math.abs(feature.y - entry.y) < 6
        expect(underName).toBe(false)
      }
    }
    expect(new Set(placed.islands.flatMap((entry) => entry.features.map((feature) => feature.kind))).size).toBeGreaterThan(2)
  })

  it('dresses the north in snow and firs, the middle in forest, the south in sand and cacti', () => {
    const kinds = (id: string) => placed.islands.find((entry) => entry.id === id)!.features.map((feature) => feature.kind)
    const north = kinds('clm')
    const middle = kinds('al')
    const south = kinds('chat')

    expect(north).toContain('snowpeak')
    expect(north).toContain('fir')
    expect(north.every((kind) => ['snowpeak', 'fir', 'hill'].includes(kind))).toBe(true)
    expect(middle.filter((kind) => kind === 'tree').length).toBeGreaterThan(middle.length / 2)
    expect(middle.every((kind) => ['peak', 'tree', 'hill'].includes(kind))).toBe(true)
    expect(south).toContain('cactus')
    expect(south).toContain('dune')
    expect(south.every((kind) => ['dune', 'cactus', 'palm', 'hill'].includes(kind))).toBe(true)
  })

  it('pushes crowded islands apart, a lane further where ships run between them', () => {
    const crowd = layout({
      ...chart,
      islands: [island('a', { x: 0.5, y: 0.5 }), island('b', { x: 0.5, y: 0.5 }), island('c', { x: 0.52, y: 0.52 }), island('d', { x: 0.48, y: 0.5 })],
      routes: [route('a', 'c', 'REST')],
    })
    const [a, b, c, d] = crowd.islands
    const shore = (one: typeof a, other: typeof a) => distance(one!, other!) - (one!.r + other!.r) * 1.2
    for (const [one, other] of [[a, b], [a, d], [b, c], [b, d], [c, d]] as const) expect(shore(one, other)).toBeGreaterThan(SEA_GAP - 1)
    expect(shore(a, c)).toBeGreaterThan(LANE_GAP - 1)
  })

  it('moves islands side by side far enough apart that their names do not run into each other', () => {
    const named = layout({
      ...chart,
      islands: [island('mon', { x: 0, y: 0.1, size: 0.7, label: 'Monitoring Console' }), island('adm', { x: 0.08, y: 0.1, size: 0.7, label: 'Administrator' })],
      routes: [],
    }, 1300)
    const [mon, adm] = named.islands
    const half = (entry: typeof mon) => entry!.label.length * labelSize(entry!.r) * 0.29
    expect(adm!.x - mon!.x).toBeGreaterThan(half(mon) + half(adm))
  })

  it('keeps islands out of the boxes kept for title, rose and legend', () => {
    const corner = { x: WIDTH - 400, y: HEIGHT - 400, w: 372, h: 372 }
    const kept = layout({ ...chart, islands: [island('al', { x: 1, y: 1 })], routes: [] }, WIDTH, [corner])
    const [al] = kept.islands
    const near = { x: Math.min(Math.max(al!.x, corner.x), corner.x + corner.w), y: Math.min(Math.max(al!.y, corner.y), corner.y + corner.h) }
    expect(distance(al!, near)).toBeGreaterThan(al!.r)
  })

  it('sends ships to land beyond the chart off its eastern edge, clear of the boxes kept there', () => {
    const legend = { x: WIDTH - 340, y: HEIGHT - 400, w: 312, h: 372 }
    const far = layout(
      {
        ...chart,
        islands: [island('ki', { x: 0.7, y: 0.4 }), island('llm', { x: 1, y: 0.9, beyond: true })],
        routes: [route('ki', 'llm', 'REST'), route('llm', 'ki', 'REST')],
      },
      WIDTH,
      [legend],
    )
    expect(far.islands.map((entry) => entry.id)).toEqual(['ki'])
    expect(far.harbours.map((entry) => entry.island)).toEqual(['ki'])
    expect(far.beyond).toMatchObject([{ id: 'llm', label: 'LLM' }])
    expect(far.beyond[0]!.y).toBeLessThan(legend.y)
    const [out, back] = far.routes
    expect(end(out!.path)[0]).toBeGreaterThan(WIDTH)
    expect(start(back!.path)[0]).toBeGreaterThan(WIDTH)
    expect(far.routes.every((entry) => entry.beyond)).toBe(true)
    expect(placed.routes.some((entry) => entry.beyond)).toBe(false)
  })

  it('keeps the unnamed rocks off every route', () => {
    const lanes = placed.routes.flatMap((entry) => samplePath(entry.path, 40))
    expect(placed.islets.length).toBeGreaterThan(0)
    for (const islet of placed.islets) expect(Math.min(...lanes.map((p) => distance(p, islet)))).toBeGreaterThan(15)
  })

  it('sails only over water, past every coast and round its own', () => {
    const blocked: MapPayload = {
      title: 'Riff',
      islands: [
        island('west', { x: 0, y: 0.5 }),
        island('reef', { x: 0.5, y: 0.5, size: 2 }),
        island('east', { x: 1, y: 0.5 }),
        island('north', { x: 0.5, y: 0, ports: ['REST'] }),
        island('south', { x: 0.5, y: 1 }),
      ],
      routes: [route('west', 'east', 'REST'), route('north', 'south', 'REST'), route('east', 'west', 'MCP'), route('south', 'north', 'GraphQL')],
      problems: [],
    }
    for (const width of [1300, WIDTH, 2600]) {
      const sea = layout(blocked, width)
      for (const entry of sea.routes) expect(coastGap(entry.path, sea.islands)).toBeGreaterThan(8)
    }
  })

  it('takes a detour where no single bend gets past the islands in between', () => {
    const wall: MapPayload = {
      title: 'Wall',
      islands: [
        island('west', { x: 0, y: 0.5 }),
        ...[0, 1 / 3, 2 / 3, 1].map((y, index) => island(`front${index}`, { x: 0.4, y })),
        ...[1 / 6, 1 / 2, 5 / 6].map((y, index) => island(`back${index}`, { x: 0.6, y })),
        island('east', { x: 1, y: 0.5 }),
      ],
      routes: [route('west', 'east', 'REST')],
      problems: [],
    }
    const sea = layout(wall)
    const [passage] = sea.routes
    expect(passage!.path.match(/Q/g)!.length).toBeGreaterThan(1)
    expect(coastGap(passage!.path, sea.islands)).toBeGreaterThan(8)
  })

  it('writes route labels left to right and sets them over open water', () => {
    const labelled = layout({ ...chart, routes: chart.routes.map((entry) => ({ ...entry, label: 'Akten und Vorgänge' })) })
    for (const entry of labelled.routes) {
      const [startX] = start(entry.labelPath)
      const [endX] = end(entry.labelPath)
      expect(startX).toBeLessThanOrEqual(endX!)
      const spot = entry.labelAt.beside ?? entry.labelAt
      for (const island of labelled.islands) expect(distance(spot, island)).toBeGreaterThan(radiusAt(island, Math.atan2(spot.y - island.y, spot.x - island.x)))
    }
  })
})
