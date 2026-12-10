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

export type FeatureKind = 'peak' | 'hill' | 'tree' | 'palm' | 'snowpeak' | 'fir' | 'cactus' | 'dune'

export type Climate = 'north' | 'middle' | 'south'

export const climateOf = (y: number): Climate => (y < HEIGHT * 0.36 ? 'north' : y > HEIGHT * 0.64 ? 'south' : 'middle')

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
  beyond: boolean
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Beyond extends Point {
  id: string
  label: string
}

export interface Layout {
  width: number
  islands: PlacedIsland[]
  beyond: Beyond[]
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
  const climate = climateOf(island.y)
  const wanted = Math.round((5 + (island.r / BASE_RADIUS) ** 2 * 8) * (climate === 'middle' ? 1.6 : 1))
  const placed: Feature[] = []
  for (let tries = 0; tries < 400 && placed.length < wanted; tries++) {
    const angle = rand() * TAU
    const mountainous = Math.abs(normalise(angle - range)) < 1.25
    const roll = rand()
    const kind: FeatureKind =
      climate === 'north'
        ? mountainous ? (roll < 0.85 ? 'snowpeak' : 'hill') : roll < 0.6 ? 'fir' : roll < 0.85 ? 'snowpeak' : 'hill'
        : climate === 'south'
          ? mountainous ? (roll < 0.7 ? 'dune' : 'hill') : roll < 0.5 ? 'cactus' : roll < 0.8 ? 'palm' : 'dune'
          : mountainous ? (roll < 0.6 ? 'peak' : 'hill') : roll < 0.85 ? 'tree' : 'hill'
    const height =
      kind === 'peak'
        ? between(rand, 12, 18)
        : kind === 'snowpeak'
          ? between(rand, 10, 15)
          : kind === 'palm' || kind === 'fir' || kind === 'cactus'
            ? between(rand, 8, 12)
            : kind === 'hill'
              ? between(rand, 7, 10)
              : kind === 'dune'
                ? between(rand, 5, 8)
                : between(rand, 5.5, 7.5)
    const reach = between(rand, 0.15, 0.85) * radiusAt(island, angle)
    const x = island.x + Math.cos(angle) * reach
    const y = island.y + Math.sin(angle) * reach
    const inland = (px: number, py: number) =>
      Math.hypot(px - island.x, py - island.y) < radiusAt(island, Math.atan2(py - island.y, px - island.x)) - 7
    const spread = height * (kind === 'peak' || kind === 'snowpeak' ? 1.2 : kind === 'dune' ? 1.4 : 0.8)
    if (!inland(x - spread, y) || !inland(x + spread, y) || !inland(x, y - height)) continue
    if (x + spread > label.x0 && x - spread < label.x1 && y > label.y0 && y - height < label.y1) continue
    if (harbours.some((harbour) => Math.hypot(harbour.x - x, harbour.y - y) < 26)) continue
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

interface Segment {
  a: Point
  c: Point
  b: Point
}

export function segmentsOf(path: string): Segment[] {
  const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number)
  const segments: Segment[] = []
  let a = { x: numbers[0]!, y: numbers[1]! }
  for (let i = 2; i + 3 < numbers.length; i += 4) {
    const b = { x: numbers[i + 2]!, y: numbers[i + 3]! }
    segments.push({ a, c: { x: numbers[i]!, y: numbers[i + 1]! }, b })
    a = b
  }
  return segments
}

const pathOf = (start: Point, rest: { c: Point; b: Point }[]) =>
  `M${f(start.x)} ${f(start.y)}${rest.map(({ c, b }) => `Q${f(c.x)} ${f(c.y)} ${f(b.x)} ${f(b.y)}`).join('')}`

function reversed(path: string): string {
  const segments = segmentsOf(path).reverse()
  return pathOf(segments[0]!.b, segments.map(({ a, c }) => ({ c, b: a })))
}

export function pointAlong(path: string, t: number): Point & { angle: number } {
  const segments = segmentsOf(path)
  const scaled = Math.min(Math.max(t, 0), 1) * segments.length
  const index = Math.min(segments.length - 1, Math.floor(scaled))
  const { a, c, b } = segments[index]!
  return quadraticAt(a, c, b, scaled - index)
}

export function samplePath(path: string, count: number): Point[] {
  return segmentsOf(path).flatMap(({ a, c, b }, index) =>
    Array.from({ length: count + (index === 0 ? 1 : 0) }, (_, i) => quadraticAt(a, c, b, (i + (index === 0 ? 0 : 1)) / count)),
  )
}

const lengthOf = (path: string) =>
  samplePath(path, 16).reduce((sum, p, i, all) => (i === 0 ? 0 : sum + Math.hypot(p.x - all[i - 1]!.x, p.y - all[i - 1]!.y)), 0)

/**
 * The first spot from the middle outwards where the whole label lies over open water: off every island,
 * clear of harbours and of other routes. On a steep route both sides of the line are tried.
 */
function labelSpot(path: string, text: string | null, islands: PlacedIsland[], harbours: Harbour[], lanes: Point[]): LabelSpot {
  const length = lengthOf(path) || 1
  const width = (text?.length ?? 0) * LABEL_WIDTH
  const free = (p: Point) =>
    !islands.some((island) => Math.hypot(p.x - island.x, p.y - island.y) < radiusAt(island, Math.atan2(p.y - island.y, p.x - island.x)) + 10) &&
    !harbours.some((harbour) => Math.hypot(p.x - harbour.x, p.y - harbour.y) < 36) &&
    !lanes.some((lane) => Math.hypot(p.x - lane.x, p.y - lane.y) < 12)
  const covered = (t: number, sign: 1 | -1): Point[] => {
    const level = beside(pointAlong(path, t), sign)
    if (!level) {
      const reach = width / 2 / length
      return [-1, -0.5, 0, 0.5, 1].map((k) => pointAlong(path, t + k * reach))
    }
    const left = level.anchor === 'start' ? level.x : level.anchor === 'end' ? level.x - width : level.x - width / 2
    return [0, 0.25, 0.5, 0.75, 1].map((k) => ({ x: left + k * width, y: level.y }))
  }
  const choices = [0.5, 0.42, 0.58, 0.35, 0.65, 0.28, 0.72, 0.22, 0.78].flatMap((t) => [1, -1].map((sign) => ({ t, sign: sign as 1 | -1 })))
  const { t, sign } = choices.find((choice) => covered(choice.t, choice.sign).every(free)) ?? { t: 0.5, sign: 1 }
  const spot = pointAlong(path, t)
  return { x: f(spot.x), y: f(spot.y), angle: f(spot.angle), t, beside: beside(spot, sign) }
}

/** A few unnamed rocks off the quiet side of each island, clear of every route and every other coast. */
function islets(islands: PlacedIsland[], harbours: Harbour[], routes: PlacedRoute[], width: number): Islet[] {
  const lanes = routes.flatMap((route) => samplePath(route.path, 24))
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
  const loose = map.islands.filter((island) => !placed.has(island.id) && !island.beyond)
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
  for (const island of map.islands) if (island.beyond && !placed.has(island.id)) placed.set(island.id, { x: width, y: HEIGHT / 2 })
  return placed
}

export const SEA_GAP = 50
export const LANE_GAP = 110
const SHORE = 1.2
const SIGN_WIDTH = 9
const INNER_EDGE = 52

const nearestIn = (box: Rect, p: Point) => ({
  x: Math.min(Math.max(p.x, box.x), box.x + box.w),
  y: Math.min(Math.max(p.y, box.y), box.y + box.h),
})

function relax(bodies: (Point & { id: string; r: number; name: number })[], linked: (a: string, b: string) => boolean, width: number, reserved: Rect[]) {
  const reach = (r: number) => r * SHORE
  for (let round = 0; round < 400; round++) {
    let moved = false
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const [a, b] = [bodies[i]!, bodies[j]!]
        const need = reach(a.r) + reach(b.r) + (linked(a.id, b.id) ? LANE_GAP : SEA_GAP)
        const names = a.name + b.name + 16
        if (Math.abs(b.y - a.y) < 34 && Math.abs(b.x - a.x) < names) {
          const sign = b.x > a.x || (b.x === a.x && i % 2 === 0) ? 1 : -1
          const push = (names - Math.abs(b.x - a.x)) / 2 + 0.05
          a.x -= sign * push
          b.x += sign * push
          moved = true
        }
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        if (d >= need) continue
        const [ux, uy] = d > 0.01 ? [(b.x - a.x) / d, (b.y - a.y) / d] : [Math.cos(i + j), Math.sin(i + j)]
        const push = (need - d) / 2 + 0.05
        a.x -= ux * push
        a.y -= uy * push
        b.x += ux * push
        b.y += uy * push
        moved = true
      }
    }
    for (const body of bodies) {
      const edge = INNER_EDGE + reach(body.r)
      body.x = Math.min(Math.max(body.x, edge), width - edge)
      body.y = Math.min(Math.max(body.y, edge), HEIGHT - edge)
      for (const box of reserved) {
        const near = nearestIn(box, body)
        const d = Math.hypot(body.x - near.x, body.y - near.y)
        const need = reach(body.r) + 20
        if (d >= need) continue
        if (d > 0.01) {
          body.x = near.x + ((body.x - near.x) / d) * need
          body.y = near.y + ((body.y - near.y) / d) * need
        } else {
          const exits = [
            { x: box.x - need, y: body.y },
            { x: box.x + box.w + need, y: body.y },
            { x: body.x, y: box.y - need },
            { x: body.x, y: box.y + box.h + need },
          ].filter((p) => p.x > edge && p.x < width - edge && p.y > edge && p.y < HEIGHT - edge)
          const best = exits.sort((p, q) => Math.hypot(p.x - body.x, p.y - body.y) - Math.hypot(q.x - body.x, q.y - body.y))[0]
          if (best) Object.assign(body, best)
        }
        moved = true
      }
    }
    if (!moved) break
  }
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

const CLEARANCE = 10
const HARBOUR_ZONE = 14
const CELL = 14

interface Sea {
  width: number
  islands: PlacedIsland[]
  blocked: Rect[]
}

const inBox = (p: Point, box: Rect, margin: number) =>
  p.x > box.x - margin && p.x < box.x + box.w + margin && p.y > box.y - margin && p.y < box.y + box.h + margin

const insideCoast = (p: Point, island: PlacedIsland, margin: number) =>
  Math.hypot(p.x - island.x, p.y - island.y) < radiusAt(island, Math.atan2(p.y - island.y, p.x - island.x)) + margin

const onChart = (p: Point, sea: Sea) => p.x > 30 && p.x < sea.width - 30 && p.y > 30 && p.y < HEIGHT - 30

export function overWater(path: string, sea: Sea, a: Point, b: Point): boolean {
  const points = segmentsOf(path).flatMap(({ a: from, c, b: to }) => {
    const steps = Math.max(8, Math.ceil((Math.hypot(c.x - from.x, c.y - from.y) + Math.hypot(to.x - c.x, to.y - c.y)) / 4))
    return Array.from({ length: steps + 1 }, (_, i) => quadraticAt(from, c, to, i / steps))
  })
  return points.every(
    (p) =>
      Math.hypot(p.x - a.x, p.y - a.y) < HARBOUR_ZONE ||
      Math.hypot(p.x - b.x, p.y - b.y) < HARBOUR_ZONE ||
      (onChart(p, sea) && !sea.islands.some((island) => insideCoast(p, island, CLEARANCE)) && !sea.blocked.some((box) => inBox(p, box, 6))),
  )
}

const towards = (p: Point, q: Point, k: number) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k })

const straight = (p: Point, q: Point) => pathOf(p, [{ c: towards(p, q, 0.5), b: q }])

function waterway(start: Point, goal: Point, sea: Sea): Point[] | null {
  const columns = Math.ceil(sea.width / CELL)
  const rows = Math.ceil(HEIGHT / CELL)
  const centre = (index: number) => ({ x: (index % columns) * CELL + CELL / 2, y: Math.floor(index / columns) * CELL + CELL / 2 })
  const water = Array.from({ length: columns * rows }, (_, index) => {
    const p = centre(index)
    return onChart(p, sea) && !sea.islands.some((island) => insideCoast(p, island, CLEARANCE + CELL * 0.75)) && !sea.blocked.some((box) => inBox(p, box, CELL))
  })
  const nearest = (p: Point) =>
    water.reduce(
      (best, open, index) => {
        if (!open) return best
        const c = centre(index)
        const d = Math.hypot(c.x - p.x, c.y - p.y)
        return d < best.d ? { index, d } : best
      },
      { index: -1, d: Infinity },
    ).index
  const [from, to] = [nearest(start), nearest(goal)]
  if (from < 0 || to < 0) return null

  const cost = new Map<number, number>([[from, 0]])
  const came = new Map<number, number>()
  const open = new Set([from])
  const goalAt = centre(to)
  while (open.size > 0) {
    let current = -1
    let lowest = Infinity
    for (const index of open) {
      const p = centre(index)
      const score = cost.get(index)! + Math.hypot(p.x - goalAt.x, p.y - goalAt.y)
      if (score < lowest) {
        lowest = score
        current = index
      }
    }
    if (current === to) break
    open.delete(current)
    const [cx, cy] = [current % columns, Math.floor(current / columns)]
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const [nx, ny] = [cx + dx, cy + dy]
      if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) continue
      const next = ny * columns + nx
      if (!water[next]) continue
      const step = cost.get(current)! + Math.hypot(dx, dy) * CELL
      if (step < (cost.get(next) ?? Infinity)) {
        cost.set(next, step)
        came.set(next, current)
        open.add(next)
      }
    }
  }
  if (from !== to && !came.has(to)) return null
  const cells = [to]
  while (cells[0] !== from) cells.unshift(came.get(cells[0]!)!)
  return cells.map(centre)
}

function detour(a: Harbour, b: Harbour, sea: Sea): string | null {
  const off = (harbour: Harbour) => ({
    x: harbour.x + Math.cos(harbour.angle) * (CLEARANCE + CELL),
    y: harbour.y + Math.sin(harbour.angle) * (CLEARANCE + CELL),
  })
  const [start, goal] = [off(a), off(b)]
  const cells = waterway(start, goal, sea)
  if (!cells) return null
  const corners: Point[] = [a, start, ...cells, goal, b]
  const pulled: Point[] = [a]
  for (let at = 0; at < corners.length - 1; ) {
    let reach = corners.length - 1
    while (reach > at + 1 && !overWater(straight(corners[at]!, corners[reach]!), sea, a, b)) reach--
    pulled.push(corners[reach]!)
    at = reach
  }
  for (const rounding of [0.5, 0.3, 0.15, 0]) {
    const rest: { c: Point; b: Point }[] = []
    let from = pulled[0]!
    for (let i = 1; i < pulled.length - 1; i++) {
      const corner = pulled[i]!
      const enter = towards(corner, pulled[i - 1]!, rounding)
      const leave = towards(corner, pulled[i + 1]!, rounding)
      if (rounding > 0) {
        rest.push({ c: towards(from, enter, 0.5), b: enter })
        rest.push({ c: corner, b: leave })
        from = leave
      } else {
        rest.push({ c: towards(from, corner, 0.5), b: corner })
        from = corner
      }
    }
    rest.push({ c: towards(from, b, 0.5), b })
    const path = pathOf(a, rest)
    if (overWater(path, sea, a, b)) return path
  }
  return null
}

function course(a: Harbour, b: Harbour, side: number, bend: number, sea: Sea): string {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
  const bent = (k: number) => pathOf(a, [{ c: { x: (a.x + b.x) / 2 + normal.x * k * length, y: (a.y + b.y) / 2 + normal.y * k * length }, b }])
  const tries = [bend, 0.04, 0.24, 0.34, 0.46, 0.6].flatMap((k) => [side * k, -side * k])
  return tries.map(bent).find((path) => overWater(path, sea, a, b)) ?? detour(a, b, sea) ?? bent(side * bend)
}

export function layout(map: MapPayload, width = WIDTH, reserved: Rect[] = []): Layout {
  const at = positions(map, width)
  const charted = map.islands.filter((island) => !island.beyond)
  const bodies = charted.map((island) => {
    const r = BASE_RADIUS * island.size
    return { id: island.id, ...at.get(island.id)!, r, name: island.label.length * labelSize(r) * 0.29 }
  })
  const linked = (a: string, b: string) => map.routes.some((route) => (route.from === a && route.to === b) || (route.from === b && route.to === a))
  relax(bodies, linked, width, reserved)
  const islands: PlacedIsland[] = charted.map((island, index) => {
    const { x, y, r } = bodies[index]!
    const base = { id: island.id, x: f(x), y: f(y), r }
    return {
      ...base,
      label: island.label,
      coast: ring(base, 0, 180),
      shoals: [6, 12, 19, 27].map((offset) => ring(base, offset, 120)),
      features: [],
    }
  })
  const beyond: Beyond[] = map.islands
    .filter((island) => island.beyond)
    .map((island) => ({ id: island.id, label: island.label, x: width + 60, y: f(exitHeight(at.get(island.id)!.y, width, reserved)) }))
  const byId = new Map<string, Point>([...islands, ...beyond].map((island) => [island.id, island]))
  const offChart = new Map(beyond.map((entry) => [entry.id, entry]))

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
  const harbour = (island: string, protocol: string): Harbour => {
    const far = offChart.get(island)
    if (far) return { island, protocol, x: f(width - INNER_EDGE - 20), y: far.y, angle: Math.PI }
    return harbours.find((entry) => entry.island === island && entry.protocol === protocol)!
  }
  const sea: Sea = { width, islands, blocked: reserved }

  const pairs = new Map<string, number>()
  const courses: Omit<PlacedRoute, 'labelAt'>[] = map.routes.map((route, index) => {
    const a = harbour(route.from, route.via)
    const b = harbour(route.to, route.via)
    const ordered = [route.from, route.to].sort()
    const pair = ordered.join('|')
    const facing = ordered[0] === route.from ? 1 : -1
    const seen = pairs.get(pair) ?? 0
    pairs.set(pair, seen + 1)
    const side = facing * (seen % 2 === 0 ? 1 : -1) * (hash(pair) % 2 === 0 ? 1 : -1)
    const path = offChart.has(route.to)
      ? offTheEdge(course(a, b, side, 0.14, sea), b, width)
      : offChart.has(route.from)
        ? reversed(offTheEdge(course(b, a, -side, 0.14, sea), a, width))
        : course(a, b, side, 0.14 + 0.1 * Math.floor(seen / 2), sea)
    const start = segmentsOf(path)[0]!.a
    const finish = segmentsOf(path).at(-1)!.b
    const mid = pointAlong(path, 0.5)
    return {
      key: `${route.from}-${route.to}-${route.via}-${index}`,
      from: route.from,
      to: route.to,
      via: route.via,
      label: route.label,
      ship: shipFor(route.via),
      path,
      labelPath: finish.x < start.x ? reversed(path) : path,
      mid: { x: f(mid.x), y: f(mid.y), angle: f(mid.angle) },
      upsideDown: finish.x < start.x,
      length: f(lengthOf(path)),
      beyond: offChart.has(route.from) || offChart.has(route.to),
    }
  })

  const lanes = courses.map((placed) => samplePath(placed.path, 40))
  const signs = beyond.flatMap((far) => {
    const length = (far.label.length + 8) * SIGN_WIDTH
    return Array.from({ length: Math.ceil(length / 10) + 1 }, (_, i) => [
      { x: width - INNER_EDGE - i * 10, y: far.y - 18 },
      { x: width - INNER_EDGE - i * 10, y: far.y - 30 },
    ]).flat()
  })
  const routes: PlacedRoute[] = courses.map((placed, index) => ({
    ...placed,
    labelAt: labelSpot(placed.path, placed.label, islands, harbours, [...lanes.filter((_, other) => other !== index).flat(), ...signs]),
  }))

  for (const island of islands) island.features = features(island, harbours)
  const protocols = [...new Set([...map.islands.flatMap((island) => island.ports), ...map.routes.map((route) => route.via)])]
  return { width, islands, beyond, islets: islets(islands, harbours, routes, width), harbours, routes, protocols }
}

function exitHeight(y: number, width: number, reserved: Rect[]): number {
  const edge = reserved.filter((box) => box.x + box.w > width - INNER_EDGE - 80)
  const clear = (h: number) => h > INNER_EDGE + 20 && h < HEIGHT - INNER_EDGE - 20 && edge.every((box) => h < box.y - 30 || h > box.y + box.h + 30)
  for (let step = 0; step < HEIGHT; step += 10) {
    if (clear(y - step)) return y - step
    if (clear(y + step)) return y + step
  }
  return y
}

const offTheEdge = (path: string, gate: Point, width: number) => `${path}Q${f(width - 10)} ${gate.y} ${f(width + 60)} ${gate.y}`
