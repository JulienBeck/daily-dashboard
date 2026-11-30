import { describe, expect, it } from 'vitest'
import { fitFigure, MARGIN, relative } from './framing.js'

const reach = (height: number, fov: number) => (MARGIN * height) / (2 * Math.tan((fov * Math.PI) / 360))

describe('fitFigure', () => {
  const figure = { width: 0.6, height: 1.8 }

  it('frames the figure in the whole canvas when there is no focus', () => {
    const framing = fitFigure({ width: 300, height: 600 }, null, figure, 22)
    expect(framing.offsetX).toBe(0)
    expect(framing.offsetY).toBe(0)
    expect(framing.distance).toBeCloseTo(reach(600, 22) * (1.8 / 600))
  })

  it('moves the figure into the focus by shifting the view, not the camera', () => {
    const framing = fitFigure({ width: 1000, height: 600 }, { x: 100, y: 0, width: 200, height: 600 }, figure, 22)
    expect(framing.offsetX).toBe(300)
    expect(framing.offsetY).toBe(0)
  })

  it('keeps the figure the size of the focus, not of the canvas', () => {
    const tall = fitFigure({ width: 1000, height: 600 }, { x: 0, y: 0, width: 400, height: 300 }, figure, 22)
    expect(tall.distance).toBeCloseTo(reach(600, 22) * (1.8 / 300))
    expect(tall.offsetY).toBe(150)
  })

  it('backs off further when the focus is narrower than the figure is wide', () => {
    const narrow = fitFigure({ width: 1000, height: 600 }, { x: 0, y: 0, width: 50, height: 600 }, figure, 22)
    expect(narrow.distance).toBeCloseTo(reach(600, 22) * (0.6 / 50))
  })

  it('ignores a focus that has not been laid out yet', () => {
    expect(fitFigure({ width: 300, height: 600 }, { x: 10, y: 10, width: 0, height: 0 }, figure, 22).offsetX).toBe(0)
  })
})

describe('relative', () => {
  it('measures the focus from the canvas corner', () => {
    const outer = { left: 100, top: 50, width: 800, height: 600 } as DOMRect
    const inner = { left: 160, top: 70, width: 200, height: 500 } as DOMRect
    expect(relative(inner, outer)).toEqual({ x: 60, y: 20, width: 200, height: 500 })
  })
})
