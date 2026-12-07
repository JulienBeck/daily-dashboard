import { type MapPayload, shipFor, type ShipKind } from '../../shared/map.js'
import { random } from '../seasonDecor.js'

/** The chart's width when nothing else is known; the overlay stretches it to the shape of the window. */
export const WIDTH = 1600
export const HEIGHT = 1000
export const MARGIN = 150
export const BASE_RADIUS = 62

export interface Point {
  x: number
  y: number
}

export type FeatureKind = 'peak' | 'hill' | 'tree' | 'palm'

/** A small ink drawing on an island; x and y mark the foot of it. */
export interface Feature {
  kind: FeatureKind
  x: number
  y: number
  size: number
  flip: boolean
}

export interface PlacedIsland {
  id: string
  label: string
  x: number
  y: number
  r: number
  coast: string
  /** Ripple lines drawn in the water around the coast, nearest first. */
  shoals: string[]
  features: Feature[]
}

/** A rock or islet without a name, set off the coast of a charted island. */
export interface Islet {
  x: number
  y: number
  coast: string
  shoal: string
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
  /** The same curve, always running left to right, so a label along it never stands on its head. */
  labelPath: string
  /** Where along the route its label goes: near the middle, but off any island and clear of harbours. */
  labelAt: LabelSpot
  mid: Point & { angle: number }
  upsideDown: boolean
  length: number
}

export interface Layout {
  width: number
  islands: PlacedIsland[]
  islets: Islet[]
  harbours: Harbour[]
  routes: PlacedRoute[]
  protocols: string[]
}

const f = (n: number) => Number(n.toFixed(1))
const TAU = Math.PI * 2

export function hash(text: string): number {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return h >>> 0
}

const between = (rand: () => number, lo: number, hi: number) => lo + rand() * (hi - lo)
const normalise = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/**
 * The coast as a radius per angle, in units of the island's radius: a broad wobble for the overall
 * shape, a few capes and bays, and fine harmonics so the shore frays like a hand-drawn one.
 */
function profile(seed: number): (angle: number) => number {
  const rand = random(seed)
  const phase = Array.from({ length: 8 }, () => rand() * TAU)
  const lobes = Array.from({ length: 2 + Math.floor(rand() * 3) }, () => ({
    at: rand() * TAU,
    rise: between(rand, -0.2, 0.32),
    width: between(rand, 0.14, 0.32),
  }))
  return (angle) => {
    const broad = 0.16 * Math.sin(2 * angle + phase[0]!) + 0.09 * Math.sin(3 * angle + phase[1]!) + 0.05 * Math.sin(5 * angle + phase[2]!)
    const fray =
      0.035 * Math.sin(7 * angle + phase[3]!) +
      0.024 * Math.sin(11 * angle + phase[4]!) +
      0.015 * Math.sin(17 * angle + phase[5]!) +
      0.009 * Math.sin(26 * angle + phase[6]!) +
      0.005 * Math.sin(39 * angle + phase[7]!)
    const capes = lobes.reduce((sum, lobe) => sum + lobe.rise * Math.exp(-((normalise(angle - lobe.at) / lobe.width) ** 2)), 0)
    return Math.max(0.55, 1 + broad + fray + capes)
  }
}

const profiles = new Map<string, (angle: number) => number>()

function profileOf(id: string) {
  let shape = profiles.get(id)
  if (!shape) {
    shape = profile(hash(id))
    profiles.set(id, shape)
  }
  return shape
}

export function radiusAt(island: Pick<PlacedIsland, 'id' | 'r'>, angle: number): number {
  return island.r * profileOf(island.id)(angle)
}

/** The coast pushed out by `offset`, smoothed more the further out it lies, as ripple lines are. */
function ring(island: Pick<PlacedIsland, 'id' | 'r' | 'x' | 'y'>, offset: number, steps: number): string {
  const window = offset / Math.max(island.r, 1)
  const points = Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * TAU
    const taps = offset > 0 ? [-1, -0.5, 0, 0.5, 1] : [0]
    const r = taps.reduce((sum, tap) => sum + radiusAt(island, angle + tap * window), 0) / taps.length + offset
    return `${f(island.x + Math.cos(angle) * r)} ${f(island.y + Math.sin(angle) * r)}`
  })
  return `M${points.join('L')}Z`
}

export const labelSize = (r: number) => Math.round(15 + r / 14)

/** Mountains gather on one side of an island, trees and palms on the rest; none under the name or a harbour. */
function features(island: PlacedIsland, harbours: Harbour[]): Feature[] {
  const rand = random(hash(`${island.id}:land`))
  const size = labelSize(island.r)
  const half = island.label.length * size * 0.29 + 6
  const label = { x0: island.x - half, x1: island.x + half, y0: island.y - size, y1: island.y + 12 }
  const range = rand() * TAU
  const wanted = Math.round(5 + (island.r / BASE_RADIUS) ** 2 * 8)
  const placed: Feature[] = []
  for (let tries = 0; tries < 400 && placed.length < wanted; tries++) {
    const angle = rand() * TAU
    const mountainous = Math.abs(normalise(angle - range)) < 1.25
    const kind: FeatureKind = mountainous
      ? rand() < 0.75 ? 'peak' : 'hill'
      : rand() < 0.45 ? 'tree' : rand() < 0.5 ? 'palm' : 'hill'
    const height = kind === 'peak' ? between(rand, 12, 18) : kind === 'palm' ? between(rand, 9, 12) : kind === 'hill' ? between(rand, 7, 10) : between(rand, 5.5, 7.5)
    const reach = between(rand, 0.15, 0.85) * radiusAt(island, angle)
    const x = island.x + Math.cos(angle) * reach
    const y = island.y + Math.sin(angle) * reach
    const inland = (px: number, py: number) =>
      Math.hypot(px - island.x, py - island.y) < radiusAt(island, Math.atan2(py - island.y, px - island.x)) - 7
    const spread = height * (kind === 'peak' ? 1.2 : 0.8)
    if (!inland(x - spread, y) || !inland(x + spread, y) || !inland(x, y - height)) continue
    if (x + spread > label.x0 && x - spread < label.x1 && y > label.y0 && y - height < label.y1) continue
    if (harbours.some((harbour) => Math.hypot(harbour.x - x, harbour.y - y) < 18)) continue
    if (placed.some((other) => Math.hypot(other.x - x, other.y - y) < (other.size + height) * 0.62)) continue
    placed.push({ kind, x: f(x), y: f(y), size: f(height), flip: rand() < 0.5 })
  }
  return placed.sort((a, b) => a.y - b.y)
}

export interface LabelSpot extends Point {
  angle: number
  t: number
  /** Set level beside the line, because the route there is too steep to write along. */
  beside: Point & { anchor: 'start' | 'middle' | 'end' } | null
}

/** Folds a heading into -90…90°, the slope a line has whichever way it is sailed. */
const slope = (degrees: number) => ((((degrees + 90) % 180) + 180) % 180) - 90
const LABEL_WIDTH = 7.5
const LABEL_GAP = 14

/** A level label on one side of a steep line; null where the line is level enough to write along. */
function beside(spot: Point & { angle: number }, sign: 1 | -1): LabelSpot['beside'] {
  const tilt = slope(spot.angle)
  if (Math.abs(tilt) <= 32) return null
  const radians = (tilt * Math.PI) / 180
  const side = { x: sign * Math.sin(radians), y: -sign * Math.cos(radians) }
  return {
    x: f(spot.x + side.x * LABEL_GAP),
    y: f(spot.y + side.y * LABEL_GAP),
    anchor: side.x > 0.3 ? 'start' : side.x < -0.3 ? 'end' : 'middle',
  }
}

const curve = (path: string) => {
  const [ax, ay, cx, cy, bx, by] = (path.match(/-?[\d.]+/g) ?? []).map(Number) as [number, number, number, number, number, number]
  return { a: { x: ax, y: ay }, c: { x: cx, y: cy }, b: { x: bx, y: by } }
}

function sampleQuadratic(path: string, count: number): Point[] {
  const { a, c, b } = curve(path)
  return Array.from({ length: count + 1 }, (_, i) => quadraticAt(a, c, b, i / count))
}

/**
 * The first spot from the middle outwards where the whole label lies over open water: off every island,
 * clear of harbours and of other routes. On a steep route both sides of the line are tried.
 */
function labelSpot(path: string, text: string | null, islands: PlacedIsland[], harbours: Harbour[], lanes: Point[]): LabelSpot {
  const { a, c, b } = curve(path)
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const width = (text?.length ?? 0) * LABEL_WIDTH
  const free = (p: Point) =>
    !islands.some((island) => Math.hypot(p.x - island.x, p.y - island.y) < radiusAt(island, Math.atan2(p.y - island.y, p.x - island.x)) + 10) &&
    !harbours.some((harbour) => Math.hypot(p.x - harbour.x, p.y - harbour.y) < 36) &&
    !lanes.some((lane) => Math.hypot(p.x - lane.x, p.y - lane.y) < 12)
  const covered = (t: number, sign: 1 | -1): Point[] => {
    const level = beside(quadraticAt(a, c, b, t), sign)
    if (!level) {
      const reach = width / 2 / length
      return [-1, -0.5, 0, 0.5, 1].map((k) => quadraticAt(a, c, b, t + k * reach))
    }
    const left = level.anchor === 'start' ? level.x : level.anchor === 'end' ? level.x - width : level.x - width / 2
    return [0, 0.25, 0.5, 0.75, 1].map((k) => ({ x: left + k * width, y: level.y }))
  }
  const choices = [0.5, 0.42, 0.58, 0.35, 0.65, 0.28, 0.72, 0.22, 0.78].flatMap((t) => [1, -1].map((sign) => ({ t, sign: sign as 1 | -1 })))
  const { t, sign } = choices.find((choice) => covered(choice.t, choice.sign).every(free)) ?? { t: 0.5, sign: 1 }
  const spot = quadraticAt(a, c, b, t)
  return { x: f(spot.x), y: f(spot.y), angle: f(spot.angle), t, beside: beside(spot, sign) }
}

/** A few unnamed rocks off the quiet side of each island, clear of every route and every other coast. */
function islets(islands: PlacedIsland[], harbours: Harbour[], routes: PlacedRoute[], width: number): Islet[] {
  const lanes = routes.flatMap((route) => sampleQuadratic(route.path, 24))
  const result: Islet[] = []
  for (const island of islands) {
    const rand = random(hash(`${island.id}:islets`))
    const count = rand() < 0.7 ? 1 + Math.floor(rand() * 3) : 0
    const ports = harbours.filter((harbour) => harbour.island === island.id).map((harbour) => harbour.angle)
    for (let i = 0, tries = 0; i < count && tries < 30; tries++) {
      const angle = rand() * TAU
      if (ports.some((port) => Math.abs(normalise(angle - port)) < 0.7)) continue
      const size = between(rand, 4, 9)
      const reach = radiusAt(island, angle) + between(rand, 18, 38) + size
      const x = island.x + Math.cos(angle) * reach
      const y = island.y + Math.sin(angle) * reach
      if (x < 90 || x > width - 90 || y < 90 || y > HEIGHT - 90) continue
      if (lanes.some((point) => Math.hypot(point.x - x, point.y - y) < size + 16)) continue
      if (islands.some((other) => other !== island && Math.hypot(other.x - x, other.y - y) < other.r * 1.3 + size + 24)) continue
      if (result.some((other) => Math.hypot(other.x - x, other.y - y) < size + 16)) continue
      const rock = { id: `${island.id}:islet:${i}`, r: size, x, y }
      result.push({ x: f(x), y: f(y), coast: ring(rock, 0, 36), shoal: ring(rock, 4, 36) })
      i++
    }
  }
  return result
}

function positions(map: MapPayload, width: number): Map<string, Point> {
  const placed = new Map<string, Point>()
  const span = { w: width - 2 * MARGIN, h: HEIGHT - 2 * MARGIN }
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
      placed.set(island.id, { x: width / 2, y: HEIGHT / 2 })
      return
    }
    const slots = centreFree ? ordered.length - 1 : ordered.length
    const slot = centreFree ? index - 1 : index
    const angle = -Math.PI / 2 + (slot / Math.max(1, slots)) * Math.PI * 2
    placed.set(island.id, {
      x: width / 2 + Math.cos(angle) * span.w * 0.42,
      y: HEIGHT / 2 + Math.sin(angle) * span.h * 0.4,
    })
  })
  return placed
}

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

export function layout(map: MapPayload, width = WIDTH): Layout {
  const at = positions(map, width)
  const islands: PlacedIsland[] = map.islands.map((island) => {
    const { x, y } = at.get(island.id)!
    const base = { id: island.id, x, y, r: BASE_RADIUS * island.size }
    return {
      ...base,
      label: island.label,
      coast: ring(base, 0, 180),
      shoals: [6, 12, 19, 27].map((offset) => ring(base, offset, 120)),
      features: [],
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
  const courses: Omit<PlacedRoute, 'labelAt'>[] = map.routes.map((route, index) => {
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
    const path = `M${f(a.x)} ${f(a.y)}Q${f(control.x)} ${f(control.y)} ${f(b.x)} ${f(b.y)}`
    return {
      key: `${route.from}-${route.to}-${route.via}-${index}`,
      from: route.from,
      to: route.to,
      via: route.via,
      label: route.label,
      ship: shipFor(route.via),
      path,
      labelPath: b.x < a.x ? `M${f(b.x)} ${f(b.y)}Q${f(control.x)} ${f(control.y)} ${f(a.x)} ${f(a.y)}` : path,
      mid: { x: f(mid.x), y: f(mid.y), angle: f(mid.angle) },
      upsideDown: b.x < a.x,
      length: f(length),
    }
  })

  const lanes = courses.map((course) => sampleQuadratic(course.path, 40))
  const routes: PlacedRoute[] = courses.map((course, index) => ({
    ...course,
    labelAt: labelSpot(course.path, course.label, islands, harbours, lanes.filter((_, other) => other !== index).flat()),
  }))

  for (const island of islands) island.features = features(island, harbours)
  const protocols = [...new Set([...map.islands.flatMap((island) => island.ports), ...map.routes.map((route) => route.via)])]
  return { width, islands, islets: islets(islands, harbours, routes, width), harbours, routes, protocols }
}
