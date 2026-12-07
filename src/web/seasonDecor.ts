import type { SeasonKey } from '../shared/types.js'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export type Sprite =
  | 'maple'
  | 'oak'
  | 'aspen'
  | 'blossom'
  | 'leaflet'
  | 'dragonfly'
  | 'butterfly'
  | 'sparkle'

export type Piece =
  | { kind: 'snow'; d: string }
  | { kind: 'crest'; d: string }
  | { kind: 'glitter'; x: number; y: number; size: number }
  | { kind: 'ice'; d: string }
  | { kind: 'glaze'; d: string }
  | { kind: 'stem'; d: string }
  | { kind: 'frost'; box: Box }
  | { kind: 'glint'; x: number; y: number; w: number }
  | { kind: 'sun'; x: number; y: number; r: number }
  | { kind: 'sprite'; sprite: Sprite; x: number; y: number; size: number; rotate: number; colour: string }

export const REACH = 7
export const RIM = 5
export const ICICLE = 40
export const LEAF = 34
export const BLOOM = 17

type Rand = () => number

const SEED: Record<SeasonKey, number> = { winter: 11, spring: 23, summer: 37, autumn: 53 }

export function random(seed: number): Rand {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const between = (r: Rand, lo: number, hi: number) => lo + r() * (hi - lo)
const pick = <T>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)]
const f = (n: number) => Number(n.toFixed(1))

const AUTUMN = ['#c2410c', '#b45309', '#9a3412', '#a16207', '#7c2d12', '#d97706']
const BLOSSOM = ['#f7d6e0', '#ffffff', '#f3b7c9', '#fff2a8', '#d9c8f5']
const GREEN = ['#6aa84f', '#88b04b', '#4e8a3a']
const WINGS = ['#f4a62a', '#4aa3df', '#e8e2d0']

function sprite(sprite: Sprite, x: number, y: number, size: number, rotate: number, colour: string): Piece {
  return { kind: 'sprite', sprite, x: f(x), y: f(y), size: f(size), rotate: f(rotate), colour }
}

type Point = readonly [number, number]

const line = (points: readonly Point[]) => points.map(([px, py]) => `${f(px)} ${f(py)}`).join('L')

function samples(from: number, to: number, step: number): number[] {
  const xs: number[] = []
  for (let px = from; px < to; px += step) xs.push(px)
  xs.push(to)
  return xs
}

/** Fine grain on a snow edge: three sines of falling wavelength, so the crest crumbles instead of waving. */
function grain(r: Rand, amount: number): (px: number) => number {
  const [a, b, c] = [between(r, 0, 6.3), between(r, 0, 6.3), between(r, 0, 6.3)]
  return (px) => amount * (0.5 * Math.sin(px / 7.3 + a) + 0.32 * Math.sin(px / 3.1 + b) + 0.18 * Math.sin(px / 1.7 + c))
}

/** Soft bumps scattered between from and to, about one every `every` pixels. */
function bumps(r: Rand, from: number, to: number, every: number, rise: Point, width: Point): (px: number) => number {
  const list = Array.from({ length: Math.max(1, Math.round((to - from) / every)) }, () => ({
    at: between(r, from, to),
    rise: between(r, ...rise),
    width: between(r, ...width),
  }))
  return (px) => list.reduce((sum, bump) => sum + bump.rise * Math.exp(-(((px - bump.at) / bump.width) ** 2)), 0)
}

/** The stretches of an edge the snow covers; the wind leaves short bare gaps between them. */
function drifts(r: Rand, x: number, w: number): Point[] {
  const list: Point[] = []
  let at = x + between(r, -1.5, 14)
  while (at < x + w - 16) {
    const end = Math.min(x + w + 1.5, at + between(r, 120, 440))
    list.push([at, end])
    at = end + between(r, 5, 28)
  }
  return list.length ? list : [[x, x + w]]
}

/** Quarter circle from 0 to 1, so a drift ends in a rounded edge instead of a long taper. */
const roundEnd = (t: number) => Math.sqrt(1 - (1 - Math.min(1, Math.max(0, t))) ** 2)

/** A thin highlight along the crest, where the light falls on the snow. */
function crestBand(xs: readonly number[], top: (px: number) => number, thickness: (px: number) => number): string {
  const upper = xs.map((px): Point => [px, top(px)])
  const lower = [...xs].reverse().map((px): Point => [px, top(px) + thickness(px)])
  return `M${line(upper)}L${line(lower)}Z`
}

function snowCap({ x, y, w }: Box, r: Rand): Piece[] {
  const body: string[] = []
  const crest: string[] = []
  const glitter: Piece[] = []
  for (const [from, to] of drifts(r, x, w)) {
    const span = to - from
    const depth = between(r, 1.6, 3.2)
    const lumps = bumps(r, from, to, 60, [0.6, 2], [5, 16])
    const clumps = bumps(r, from, to, 14, [0.25, 0.8], [1.2, 2.8])
    const crumb = grain(r, 0.45)
    const drips = bumps(r, from, to, 90, [0.6, 2], [1.4, 2.6])
    const shine = grain(r, 0.3)
    const [rampIn, rampOut] = [between(r, 4, 9), between(r, 4, 9)]
    const fade = (px: number) => roundEnd(Math.min((px - from) / rampIn, (to - px) / rampOut))
    const height = (px: number) =>
      Math.min(REACH, fade(px) * Math.max(0.4, depth + lumps(px) + clumps(px) + crumb(px)))
    const sag = (px: number) => Math.min(RIM, fade(px) * (1.2 + drips(px)))
    const xs = samples(from, to, 2)
    const top = xs.map((px): Point => [px, y - height(px)])
    const bottom = [...xs].reverse().map((px): Point => [px, y + sag(px)])
    body.push(`M${line(top)}L${line(bottom)}Z`)
    crest.push(crestBand(xs, (px) => y - height(px), (px) => Math.min(height(px), fade(px) * (0.75 + shine(px)))))
    for (let i = Math.floor(span / 140 + r()); i > 0; i--) {
      const px = from + between(r, 0.15, 0.85) * span
      glitter.push({ kind: 'glitter', x: f(px), y: f(y - height(px) + 0.4), size: f(between(r, 2.4, 4)) })
    }
  }
  return [{ kind: 'snow', d: body.join('') }, { kind: 'crest', d: crest.join('') }, ...glitter]
}

function icicleLength(r: Rand, centre: number): number {
  const roll = r()
  const raw = roll < 0.3 ? between(r, 22, ICICLE) : roll < 0.7 ? between(r, 10, 22) : between(r, 3, 10)
  return Math.min(ICICLE, raw * (0.75 + 0.25 * centre))
}

/** A streak of light down the left flank of an icicle, so it reads as clear ice rather than a flat shape. */
function glaze(at: number, base: number, length: number, half: number, lean: number): string {
  return (
    `M${f(at - half * 0.4)} ${f(base + 0.6)}` +
    `Q${f(at - half * 0.35 + lean * 0.3)} ${f(base + length * 0.35)} ${f(at + lean * 0.62 - half * 0.12)} ${f(base + length * 0.66)}`
  )
}

function icicle(at: number, base: number, length: number, r: Rand): { shape: string; light: string } {
  const half = between(r, 1.2, 2.2) + length * 0.055
  const lean = between(r, -0.07, 0.07) * length
  const tipX = at + lean
  const tipY = base + length
  const top = base - 1
  const shoulder = between(r, 0.12, 0.4)
  const taper = between(r, 0.2, 0.55)
  const point = (side: number, depth: number, width: number) =>
    `${f(at + lean * depth + side * half * width)} ${f(base + length * depth)}`
  const light = length > 6 ? glaze(at, base, length, half, lean) : ''
  if (length > 14 && r() < 0.45) {
    const neck = between(r, 0.3, 0.5)
    const narrow = between(r, 0.45, 0.7)
    return {
      light,
      shape:
        `M${f(at - half)} ${f(top)}L${f(at + half)} ${f(top)}` +
        `C${point(1, neck * 0.4, 1)} ${point(1, neck * 0.8, narrow)} ${point(1, neck, narrow)}` +
        `C${point(1, neck + 0.12, narrow + 0.15)} ${point(1, 0.8, taper)} ${f(tipX)} ${f(tipY)}` +
        `C${point(-1, 0.8, taper)} ${point(-1, neck + 0.12, narrow + 0.15)} ${point(-1, neck, narrow)}` +
        `C${point(-1, neck * 0.8, narrow)} ${point(-1, neck * 0.4, 1)} ${f(at - half)} ${f(top)}Z`,
    }
  }
  return {
    light,
    shape:
      `M${f(at - half)} ${f(top)}L${f(at + half)} ${f(top)}` +
      `C${point(1, shoulder, 1)} ${point(1, 0.75, taper)} ${f(tipX)} ${f(tipY)}` +
      `C${point(-1, 0.75, taper)} ${point(-1, shoulder, 1)} ${f(at - half)} ${f(top)}Z`,
  }
}

/** Wide panels get more clusters, each in its own stretch of the edge so they never merge into one row. */
const clustersFor = (w: number) => (w > 1100 ? 3 : w > 600 ? 2 : 1)

function icicles({ x, y, w, h }: Box, r: Rand): Piece[] {
  const base = y + h - 1
  const count = clustersFor(w)
  const section = w / count
  const pieces: Piece[] = []
  let lights = ''
  for (let i = 0; i < count; i++) {
    const span = Math.min(section * 0.8, between(r, 45, 150))
    const start = x + i * section + between(r, 0.05, 0.95) * (section - span)
    const end = start + span
    let d =
      `M${f(start)} ${f(base)}Q${f(start + 3)} ${f(base - 1.5)} ${f(start + 7)} ${f(base - 1.5)}` +
      `L${f(end - 7)} ${f(base - 1.5)}Q${f(end - 3)} ${f(base - 1.5)} ${f(end)} ${f(base)}` +
      `Q${f(end - 3)} ${f(base + 1.1)} ${f(end - 7)} ${f(base + 0.9)}L${f(start + 7)} ${f(base + 0.9)}` +
      `Q${f(start + 3)} ${f(base + 1.1)} ${f(start)} ${f(base)}Z`
    for (let at = start + 6; at < end - 6; at += between(r, 4, 12)) {
      const centre = 1 - Math.abs((at - start) / span - 0.5) * 2
      const { shape, light } = icicle(at, base, icicleLength(r, centre), r)
      d += shape
      lights += light
    }
    pieces.push({ kind: 'ice', d })
  }
  if (lights) pieces.push({ kind: 'glaze', d: lights })
  return pieces
}

function snowPile({ w, h }: Box, r: Rand): Piece[] {
  const phase = between(r, 0, 6.3)
  const lumps = bumps(r, 0, w, 50, [0.5, 2.2], [8, 26])
  const crumb = grain(r, 0.5)
  const shine = grain(r, 0.3)
  const height = (px: number) => Math.max(1.2, 2.4 + 0.9 * Math.sin(px / 41 + phase) + lumps(px) + crumb(px))
  const xs = samples(0, w, 2)
  const top = xs.map((px): Point => [px, h - height(px)])
  return [
    { kind: 'snow', d: `M0 ${f(h)}L${line(top)}L${f(w)} ${f(h)}Z` },
    { kind: 'crest', d: crestBand(xs, (px) => h - height(px), (px) => Math.min(height(px), 0.75 + shine(px))) },
  ]
}

function cornerOrEdge(box: Box, r: Rand): [number, number] {
  const { x, y, w, h } = box
  if (r() < 0.6) return pick(r, [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as [number, number][])
  return [x + between(r, 0.12, 0.88) * w, r() < 0.7 ? y : y + h]
}

function leaves(box: Box, r: Rand): Piece[] {
  const count = pick(r, [1, 2, 2, 3, 3])
  const pieces: Piece[] = []
  for (let i = 0; i < count; i++) {
    const [px, py] = cornerOrEdge(box, r)
    const kind = pick(r, ['maple', 'oak', 'aspen'] as const)
    const extra = pick(r, [0, 1, 2, 2])
    for (let j = 0; j < extra; j++) {
      pieces.push(sprite(pick(r, ['maple', 'oak', 'aspen'] as const), px + between(r, -9, 9), py + between(r, -4, 4), between(r, 18, 26), between(r, 0, 360), pick(r, AUTUMN)))
    }
    pieces.push(sprite(kind, px, py, between(r, 26, LEAF), between(r, 0, 360), pick(r, AUTUMN)))
  }
  return pieces
}

function vine(box: Box, r: Rand): Piece[] {
  const { x, y, w, h } = box
  const fromLeft = r() < 0.5
  const edge = r() < 0.75 ? y : y + h
  const length = Math.min(w * 0.6, between(r, 70, 160))
  const sign = fromLeft ? 1 : -1
  const start = fromLeft ? x : x + w
  const along = (t: number): [number, number] => [start + sign * t * length, edge + 2.4 * Math.sin(t * 11)]
  const steps = Array.from({ length: 25 }, (_, i) => along(i / 24))
  const pieces: Piece[] = [
    { kind: 'stem', d: `M${steps.map(([px, py]) => `${f(px)} ${f(py)}`).join('L')}` },
  ]
  for (let t = 0.06; t < 1; t += between(r, 0.07, 0.12)) {
    const [px, py] = along(t)
    const side = pieces.length % 2 ? -1 : 1
    pieces.push(sprite('leaflet', px, py + side * 4, between(r, 10, 14), side * between(r, 20, 50) + (fromLeft ? 0 : 180), pick(r, GREEN)))
  }
  const blossoms = Math.floor(between(r, 3, 7))
  for (let i = 0; i < blossoms; i++) {
    const [px, py] = along(between(r, 0, 1))
    pieces.push(sprite('blossom', px, py, between(r, 11, BLOOM), between(r, 0, 72), pick(r, BLOSSOM)))
  }
  return pieces
}

function springDecor(box: Box, r: Rand): Piece[] {
  if (r() < 0.7) return vine(box, r)
  const [px, py] = cornerOrEdge(box, r)
  return [
    sprite('leaflet', px + 5, py + 3, between(r, 11, 14), between(r, 0, 360), pick(r, GREEN)),
    sprite('leaflet', px - 5, py + 2, between(r, 10, 13), between(r, 0, 360), pick(r, GREEN)),
    sprite('blossom', px, py, between(r, 13, BLOOM), between(r, 0, 72), pick(r, BLOSSOM)),
  ]
}

function summerDecor(box: Box, r: Rand): Piece[] {
  const { x, y, w, h } = box
  const pieces: Piece[] = []
  pieces.push({ kind: 'glint', x: f(x), y: f(y + 1), w: f(w) })
  const sparkles = r() < 0.4 ? 2 : 1
  for (let i = 0; i < sparkles; i++) {
    const at = x + between(r, 0.08, 0.92) * w
    pieces.push(sprite('sparkle', at, y + 1, between(r, 14, 22), between(r, 0, 30), '#fff6d8'))
  }
  if (r() < 0.25) pieces.push(sprite('sparkle', r() < 0.5 ? x : x + w, r() < 0.5 ? y : y + h, between(r, 12, 18), 0, '#fff6d8'))
  if (r() < 0.45) {
    const insect = pick(r, ['dragonfly', 'butterfly'] as const)
    const onTop = r() < 0.7
    pieces.push(
      sprite(insect, x + between(r, 0.1, 0.9) * w, onTop ? y : y + h, between(r, 22, 28), between(r, -20, 20) + (onTop ? 0 : 180), insect === 'dragonfly' ? '#3fa7a0' : pick(r, WINGS)),
    )
  }
  return pieces
}

function framePieces(season: SeasonKey, frame: Box, r: Rand): Piece[] {
  const { w, h } = frame
  if (season === 'winter') {
    return [{ kind: 'frost', box: { x: 0, y: f(h - 40), w: f(w), h: 40 } }, ...snowPile(frame, r)]
  }
  if (season === 'summer') return [{ kind: 'sun', x: f(w), y: 0, r: f(Math.max(w, h) * 0.6) }]
  const count = Math.max(4, Math.round(w / 180))
  const pieces: Piece[] = []
  for (let i = 0; i < count; i++) {
    const px = between(r, 0.03, 0.97) * w
    if (season === 'autumn') {
      pieces.push(sprite(pick(r, ['maple', 'oak', 'aspen'] as const), px, h - 4, between(r, 20, 28), between(r, 0, 360), pick(r, AUTUMN)))
    } else {
      pieces.push(sprite('leaflet', px - 6, h - 4, between(r, 10, 13), between(r, -70, -30), pick(r, GREEN)))
      pieces.push(sprite('leaflet', px + 6, h - 4, between(r, 10, 13), between(r, -150, -110), pick(r, GREEN)))
      pieces.push(sprite('blossom', px, h - 6, between(r, 11, 14), between(r, 0, 72), pick(r, BLOSSOM)))
    }
  }
  return pieces
}

export function decorate(season: SeasonKey, frame: Box, panels: readonly Box[]): Piece[] {
  const pieces = framePieces(season, frame, random(SEED[season]))
  const hanging: Piece[] = []
  panels.forEach((box, index) => {
    const r = random(SEED[season] * 1000 + index + 1)
    if (season === 'winter') {
      pieces.push(...snowCap(box, r))
      if (frame.h - (box.y + box.h) > 20 && r() < 0.85) hanging.push(...icicles(box, r))
    } else if (season === 'autumn') {
      pieces.push(...leaves(box, r))
    } else if (season === 'spring') {
      pieces.push(...springDecor(box, r))
    } else {
      pieces.push(...summerDecor(box, r))
    }
  })
  return [...pieces, ...hanging]
}
