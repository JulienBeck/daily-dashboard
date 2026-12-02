import { describe, expect, it } from 'vitest'
import type { MapPayload } from '../../shared/map.js'
import { shipFor } from '../../shared/map.js'
import { BASE_RADIUS, HEIGHT, layout, MARGIN, radiusAt, WIDTH } from './layout.js'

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

const start = (path: string) => path.match(/^M(-?[\d.]+) (-?[\d.]+)/)!.slice(1).map(Number)
const end = (path: string) => path.match(/(-?[\d.]+) (-?[\d.]+)$/)!.slice(1).map(Number)

describe('shipFor', () => {
  it('gives every interface its own kind of ship', () => {
    expect(shipFor('REST')).toBe('sloop')
    expect(shipFor('graphql')).toBe('galleon')
    expect(shipFor(' Advanced Connector ')).toBe('steamer')
    expect(shipFor('MCP')).toBe('cog')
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
    expect(placed.routes.map((entry) => entry.ship)).toEqual(['steamer', 'sloop', 'sloop', 'cog'])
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
    expect(hub).toMatchObject({ x: WIDTH / 2, y: HEIGHT / 2 })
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
})
