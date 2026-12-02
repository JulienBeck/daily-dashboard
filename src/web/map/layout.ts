import { type MapPayload, shipFor, type ShipKind } from '../../shared/map.js'

export const WIDTH = 1600
export const HEIGHT = 1000
export const MARGIN = 150
export const BASE_RADIUS = 62

export interface Point {
  x: number
  y: number
}

export interface PlacedIsland {
  id: string
  label: string
  x: number
  y: number
  r: number
  coast: string
  meadow: string
}

export interface Harbour {
  island: string
  protocol: string
  x: number
  y: number
  angle: number
}

export interface PlacedRoute {
  key: string
  from: string
  to: string
  via: string
  label: string | null
  ship: ShipKind
  path: string
  mid: Point & { angle: number }
  upsideDown: boolean
  length: number
}

export interface Layout {
  islands: PlacedIsland[]
  harbours: Harbour[]
  routes: PlacedRoute[]
  protocols: string[]
}

const f = (n: number) => Number(n.toFixed(1))

export function hash(text: string): number {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return h >>> 0
}

function wobble(seed: number) {
  const phase = (k: number) => (((seed >>> (k * 5)) & 31) / 31) * Math.PI * 2
  return (angle: number) =>
    1 + 0.16 * Math.sin(2 * angle + phase(0)) + 0.09 * Math.sin(3 * angle + phase(1)) + 0.05 * Math.sin(5 * angle + phase(2))
}

export function radiusAt(island: Pick<PlacedIsland, 'id' | 'r'>, angle: number): number {
  return island.r * wobble(hash(island.id))(angle)
}

function closedCurve(points: Point[]): string {
  const n = points.length
  const at = (i: number) => points[(i + n) % n]!
  let d = `M${f(at(0).x)} ${f(at(0).y)}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += `C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`
  }
  return `${d}Z`
}

function outline(island: Pick<PlacedIsland, 'id' | 'r' | 'x' | 'y'>, scale: number, twist = 0): string {
  const steps = 16
  const points = Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2
    const r = radiusAt(island, angle + twist) * scale
    return { x: island.x + Math.cos(angle) * r, y: island.y + Math.sin(angle) * r }
  })
  return closedCurve(points)
}

function positions(map: MapPayload): Map<string, Point> {
  const placed = new Map<string, Point>()
  const span = { w: WIDTH - 2 * MARGIN, h: HEIGHT - 2 * MARGIN }
  for (const island of map.islands) {
    if (island.x != null && island.y != null) {
      placed.set(island.id, { x: MARGIN + island.x * span.w, y: MARGIN + island.y * span.h })
    }
  }
  const loose = map.islands.filter((island) => !placed.has(island.id))
  const degree = (id: string) => map.routes.filter((route) => route.from === id || route.to === id).length
  const ordered = [...loose].sort((a, b) => degree(b.id) - degree(a.id))
  const centreFree = placed.size === 0
  ordered.forEach((island, index) => {
    if (centreFree && index === 0) {
      placed.set(island.id, { x: WIDTH / 2, y: HEIGHT / 2 })
      return
    }
    const slots = centreFree ? ordered.length - 1 : ordered.length
    const slot = centreFree ? index - 1 : index
    const angle = -Math.PI / 2 + (slot / Math.max(1, slots)) * Math.PI * 2
    placed.set(island.id, {
      x: WIDTH / 2 + Math.cos(angle) * span.w * 0.42,
      y: HEIGHT / 2 + Math.sin(angle) * span.h * 0.4,
    })
  })
  return placed
}

const normalise = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

function spread(angles: number[], gap: number): number[] {
  const result = [...angles]
  for (let round = 0; round < 12; round++) {
    let moved = false
    for (let i = 0; i < result.length; i++) {
      for (let j = i + 1; j < result.length; j++) {
        const delta = normalise(result[j]! - result[i]!)
        if (Math.abs(delta) < gap) {
          const push = (gap - Math.abs(delta)) / 2 + 0.01
          const sign = delta >= 0 ? 1 : -1
          result[i] = result[i]! - sign * push
          result[j] = result[j]! + sign * push
          moved = true
        }
      }
    }
    if (!moved) break
  }
  return result.map(normalise)
}

function quadraticAt(a: Point, c: Point, b: Point, t: number): Point & { angle: number } {
  const u = 1 - t
  const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x
  const y = u * u * a.y + 2 * u * t * c.y + t * t * b.y
  const dx = 2 * u * (c.x - a.x) + 2 * t * (b.x - c.x)
  const dy = 2 * u * (c.y - a.y) + 2 * t * (b.y - c.y)
  return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI }
}

export function layout(map: MapPayload): Layout {
  const at = positions(map)
  const islands: PlacedIsland[] = map.islands.map((island) => {
    const { x, y } = at.get(island.id)!
    const base = { id: island.id, x, y, r: BASE_RADIUS * island.size }
    return {
      ...base,
      label: island.label,
      coast: outline(base, 1),
      meadow: outline(base, 0.62, 0.4),
    }
  })
  const byId = new Map(islands.map((island) => [island.id, island]))

  const harbours: Harbour[] = []
  for (const island of islands) {
    const declared = map.islands.find((entry) => entry.id === island.id)!.ports
    const used = map.routes
      .filter((route) => route.from === island.id || route.to === island.id)
      .map((route) => route.via)
    const protocols = [...new Set([...declared, ...used])]
    const wanted = protocols.map((protocol, index) => {
      const partners = map.routes
        .filter((route) => route.via === protocol && (route.from === island.id || route.to === island.id))
        .map((route) => byId.get(route.from === island.id ? route.to : route.from)!)
      if (partners.length === 0) return Math.PI / 2 + (index - (protocols.length - 1) / 2) * 0.9
      const sx = partners.reduce((sum, other) => sum + (other.x - island.x), 0)
      const sy = partners.reduce((sum, other) => sum + (other.y - island.y), 0)
      return Math.atan2(sy, sx)
    })
    spread(wanted, 0.75).forEach((angle, index) => {
      const r = radiusAt(island, angle) + 3
      harbours.push({
        island: island.id,
        protocol: protocols[index]!,
        x: f(island.x + Math.cos(angle) * r),
        y: f(island.y + Math.sin(angle) * r),
        angle,
      })
    })
  }
  const harbour = (island: string, protocol: string) =>
    harbours.find((entry) => entry.island === island && entry.protocol === protocol)!

  const pairs = new Map<string, number>()
  const routes: PlacedRoute[] = map.routes.map((route, index) => {
    const a = harbour(route.from, route.via)
    const b = harbour(route.to, route.via)
    const ordered = [route.from, route.to].sort()
    const pair = ordered.join('|')
    const facing = ordered[0] === route.from ? 1 : -1
    const seen = pairs.get(pair) ?? 0
    pairs.set(pair, seen + 1)
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const side = facing * (seen % 2 === 0 ? 1 : -1) * (hash(pair) % 2 === 0 ? 1 : -1)
    const bend = side * (0.14 + 0.1 * Math.floor(seen / 2)) * length
    const normal = { x: -(b.y - a.y) / (length || 1), y: (b.x - a.x) / (length || 1) }
    const control = { x: (a.x + b.x) / 2 + normal.x * bend, y: (a.y + b.y) / 2 + normal.y * bend }
    const mid = quadraticAt(a, control, b, 0.5)
    return {
      key: `${route.from}-${route.to}-${route.via}-${index}`,
      from: route.from,
      to: route.to,
      via: route.via,
      label: route.label,
      ship: shipFor(route.via),
      path: `M${f(a.x)} ${f(a.y)}Q${f(control.x)} ${f(control.y)} ${f(b.x)} ${f(b.y)}`,
      mid: { x: f(mid.x), y: f(mid.y), angle: f(mid.angle) },
      upsideDown: b.x < a.x,
      length: f(length),
    }
  })

  const protocols = [...new Set([...map.islands.flatMap((island) => island.ports), ...map.routes.map((route) => route.via)])]
  return { islands, harbours, routes, protocols }
}
