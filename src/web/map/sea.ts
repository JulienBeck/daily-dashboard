import { HEIGHT, type Layout, type Point } from './layout.js'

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
  const lanes = placed.routes.flatMap((route) => {
    const [ax, ay, cx, cy, bx, by] = (route.path.match(/-?[\d.]+/g) ?? []).map(Number) as number[]
    return Array.from({ length: 31 }, (_, i) => {
      const t = i / 30
      const u = 1 - t
      return { x: u * u * ax! + 2 * u * t * cx! + t * t * bx!, y: u * u * ay! + 2 * u * t * cy! + t * t * by!, r: 26 }
    })
  })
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
