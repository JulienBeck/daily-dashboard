export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Framing {
  distance: number
  offsetX: number
  offsetY: number
}

export const MARGIN = 1 / 0.8

export function fitFigure(
  canvas: { width: number; height: number },
  focus: Rect | null,
  figure: { width: number; height: number },
  fov: number,
): Framing {
  const area = focus && focus.width > 0 && focus.height > 0 ? focus : { x: 0, y: 0, ...canvas }
  const reach = (MARGIN * canvas.height) / (2 * Math.tan((fov * Math.PI) / 360))
  return {
    distance: reach * Math.max(figure.height / area.height, figure.width / area.width),
    offsetX: canvas.width / 2 - (area.x + area.width / 2),
    offsetY: canvas.height / 2 - (area.y + area.height / 2),
  }
}

export function relative(inner: DOMRect, outer: DOMRect): Rect {
  return { x: inner.left - outer.left, y: inner.top - outer.top, width: inner.width, height: inner.height }
}
