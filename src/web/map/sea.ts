import { HEIGHT, type Layout, type Point, samplePath } from './layout.js'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** How far the chart's frame runs from the edge of the sheet, and how wide its scale band is. */
export const FRAME = 16
export const BAND = 12
/** Where the drawing area inside the frame begins. */
export const INNER = FRAME + BAND

interface Circle extends Point {
  r: number
}

/** Distance from a box to the edge of a circle, below zero when they overlap. */
const toCircle = (c: Circle, x0: number, y0: number, x1: number, y1: number) => {
  const dx = Math.max(x0 - c.x, 0, c.x - x1)
  const dy = Math.max(y0 - c.y, 0, c.y - y1)
  return Math.sqrt(dx * dx + dy * dy) - c.r
}

/** Distance between two boxes, below zero when they touch or overlap. */
const toBox = (r: Rect, x0: number, y0: number, x1: number, y1: number) => {
  const dx = Math.max(0, r.x - x1, x0 - (r.x + r.w))
  const dy = Math.max(0, r.y - y1, y0 - (r.y + r.h))
  return Math.sqrt(dx * dx + dy * dy) - 0.001
}

/**
 * The emptiest stretches of sea for drawings of the given sizes: away from every coast, lane, harbour
 * and from the boxes handed in (legend, title, compass). A size with no room left is skipped.
 *
 * Every spot on a grid is weighed by its distance to the nearest obstacle; a spot is dropped as soon
 * as one obstacle comes closer than the best spot found so far, so most of them cost only a few checks.
 */
export function openWater(placed: Layout, reserved: Rect[], sizes: { w: number; h: number }[]): (Rect | null)[] {
  const lanes = placed.routes.flatMap((route) => samplePath(route.path, 30).map((p) => ({ ...p, r: 26 })))
  const circles: Circle[] = [
    ...placed.islands.map((island) => ({ x: island.x, y: island.y, r: island.r * 1.35 + 30 })),
    ...placed.harbours.map((harbour) => ({ x: harbour.x, y: harbour.y, r: 40 })),
    ...placed.islets.map((islet) => ({ x: islet.x, y: islet.y, r: 22 })),
    ...lanes,
  ]
  const taken = [...reserved]
  const inner = INNER + 20
  return sizes.map(({ w, h }) => {
    let best: Rect | null = null
    let most = 0
    for (let y = inner + h / 2; y <= HEIGHT - inner - h / 2; y += 14) {
      spot: for (let x = inner + w / 2; x <= placed.width - inner - w / 2; x += 14) {
        const [x0, y0, x1, y1] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
        let room = Infinity
        for (const box of taken) {
          room = Math.min(room, toBox(box, x0, y0, x1, y1))
          if (room <= most) continue spot
        }
        for (const circle of circles) {
          room = Math.min(room, toCircle(circle, x0, y0, x1, y1))
          if (room <= most) continue spot
        }
        best = { x: x0, y: y0, w, h }
        most = room
      }
    }
    if (best) taken.push(best)
    return best
  })
}

export function quietestEdge(placed: Layout, reserved: Rect[], size: { w: number; h: number }): Rect {
  const inset = INNER + 16
  const lanes = placed.routes.flatMap((route) => samplePath(route.path, 30))
  const rows = [HEIGHT - inset - size.h, inset]
  const cover = (x0: number, y0: number): number => {
    const [x1, y1] = [x0 + size.w, y0 + size.h]
    if (reserved.some((box) => toBox(box, x0 - 8, y0 - 8, x1 + 8, y1 + 8) < 0)) return Infinity
    const land = placed.islands.reduce((sum, island) => sum + Math.max(0, -toCircle({ x: island.x, y: island.y, r: island.r * 1.1 + 10 }, x0, y0, x1, y1)), 0)
    const harbours = placed.harbours.filter((harbour) => toCircle({ ...harbour, r: 12 }, x0, y0, x1, y1) < 0).length
    const crossed = lanes.filter((p) => p.x > x0 - 6 && p.x < x1 + 6 && p.y > y0 - 6 && p.y < y1 + 6).length
    return land * 4 + harbours * 60 + crossed * 3
  }
  let best: Rect = { x: inset, y: rows[0]!, ...size }
  let least = Infinity
  for (const y of rows) {
    for (let x = inset; x <= placed.width - inset - size.w; x += 14) {
      const score = cover(x, y)
      if (score < least) {
        least = score
        best = { x, y, ...size }
      }
    }
  }
  return best
}
