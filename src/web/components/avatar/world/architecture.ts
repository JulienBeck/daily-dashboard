import { Color, Euler, Matrix4, Quaternion, RingGeometry, Shape, Vector3 } from 'three'
import { random } from '../../../seasonDecor.js'
import { cityGround, GATE, onRoad, PLAZA, ROAD, ROAD_LENGTH, ROAD_TURN, roadHeight } from './layout.js'
import { box, cone, cylinder, extrude, gable, gableEnds, type Kit, planar, pyramid } from './paint.js'

export interface Fixtures {
  /** Lantern centres; the first two stand on the terrace next to the figure. */
  lamps: Vector3[]
  braziers: Vector3[]
  chimneys: Vector3[]
  banners: { at: Vector3; rotation: number }[]
  pennants: Vector3[]
}

const euler = new Euler()
const quaternion = new Quaternion()
const one = new Vector3(1, 1, 1)

export function at(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): Matrix4 {
  euler.set(pitch, yaw, roll, 'YXZ')
  quaternion.setFromEuler(euler)
  return new Matrix4().compose(new Vector3(x, y, z), quaternion, one)
}

const local = (frame: Matrix4, x: number, y: number, z: number, yaw = 0) => frame.clone().multiply(at(x, y, z, yaw))

// --- small pieces -------------------------------------------------------------

function lantern(kit: Kit, fx: Fixtures, x: number, y: number, z: number, post = 3.3) {
  kit.add('trim', box(0.8, 0.55, 0.8), x, y + 0.275, z)
  kit.add('iron', cylinder(0.09, 0.13, post, 10), x, y + 0.55 + post / 2, z)
  kit.add('iron', cylinder(0.2, 0.16, 0.22, 10), x, y + 0.55 + post, z)
  const head = y + 0.55 + post + 0.5
  kit.add('iron', box(0.62, 0.07, 0.62), x, head - 0.4, z)
  kit.add('glass', box(0.46, 0.66, 0.46), x, head, z)
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    kit.add('iron', box(0.06, 0.74, 0.06), x + cx * 0.26, head, z + cz * 0.26)
  }
  kit.add('iron', pyramid(0.78, 0.42), x, head + 0.58, z)
  kit.add('gold', cone(0.07, 0.28, 6), x, head + 0.92, z)
  fx.lamps.push(new Vector3(x, head, z))
}

function balustrade(kit: Kit, from: number, to: number, z: number, y: number) {
  const length = to - from
  const mid = (from + to) / 2
  kit.add('trim', box(length, 0.24, 0.85), mid, y + 0.12, z)
  kit.add('trim', box(length, 0.2, 0.78), mid, y + 1.02, z)
  const posts = Math.max(1, Math.round(length / 2.9))
  for (let i = 0; i <= posts; i++) {
    const x = from + (length * i) / posts
    kit.add('trim', box(0.6, 1.12, 0.62), x, y + 0.56, z)
    kit.add('trim', box(0.72, 0.13, 0.74), x, y + 1.18, z)
  }
  for (let x = from + 0.35; x < to - 0.2; x += 0.38) {
    kit.add('trim', cylinder(0.08, 0.12, 0.7, 7), x, y + 0.59, z)
  }
}

// --- terrace, dais and causeway -----------------------------------------------

function terrace(kit: Kit, fx: Fixtures) {
  const top = PLAZA.level
  kit.add('floor', box(PLAZA.half * 2, 1.2, PLAZA.front - PLAZA.back), 0, top - 0.6, (PLAZA.front + PLAZA.back) / 2)
  kit.add('trim', cylinder(3.25, 3.4, 0.16, 56), 0, top + 0.08, 0)
  kit.add('dais', cylinder(2.6, 2.7, 0.15, 56), 0, -0.075, 0)
  const rune = planar(new RingGeometry(2.08, 2.2, 72).rotateX(-Math.PI / 2))
  kit.add('rune', rune, 0, 0.004, 0)
  const inner = planar(new RingGeometry(1.62, 1.66, 72).rotateX(-Math.PI / 2))
  kit.add('rune', inner, 0, 0.004, 0)

  const left = onRoad(0, -ROAD.width / 2 - 0.4)
  const right = onRoad(0, ROAD.width / 2 + 0.4)
  balustrade(kit, -PLAZA.half, left.x, PLAZA.back - 0.4, top)
  balustrade(kit, right.x, PLAZA.half, PLAZA.back - 0.4, top)
  lantern(kit, fx, left.x - 0.4, top, PLAZA.back - 0.4, 3.6)
  lantern(kit, fx, right.x + 0.4, top, PLAZA.back - 0.4, 3.6)
}

function causeway(kit: Kit, fx: Fixtures) {
  const flats: [number, number][] = []
  let start = 0
  for (const flight of ROAD.flights) {
    flats.push([start, flight])
    start = flight + ROAD.steps * ROAD.run
  }
  flats.push([start, ROAD_LENGTH + 4])
  const side = ROAD.width / 2 + 0.4

  for (const [from, to] of flats) {
    const mid = (from + to) / 2
    const length = to - from
    const height = roadHeight(mid)
    const centre = onRoad(mid)
    kit.place('floor', box(ROAD.width, 1.6, length), at(centre.x, height - 0.8, centre.z, ROAD_TURN))
    for (const lateral of [-side, side]) {
      const edge = onRoad(mid, lateral)
      kit.place('parapet', box(0.8, 1.2, length), at(edge.x, height + 0.6, edge.z, ROAD_TURN))
      kit.place('trim', box(0.95, 0.16, length), at(edge.x, height + 1.28, edge.z, ROAD_TURN))
    }
  }

  const climb = Math.atan2(ROAD.rise, ROAD.run)
  for (const flight of ROAD.flights) {
    const base = roadHeight(flight - 0.01)
    for (let k = 0; k < ROAD.steps; k++) {
      const s = flight + (k + 0.5) * ROAD.run
      const top = base + (k + 1) * ROAD.rise
      const centre = onRoad(s)
      kit.place('parapet', box(ROAD.width, 1.2, ROAD.run), at(centre.x, top - 0.6, centre.z, ROAD_TURN))
    }
    const run = ROAD.steps * ROAD.run
    const length = Math.hypot(run, ROAD.steps * ROAD.rise)
    const mid = flight + run / 2
    const height = base + (ROAD.steps * ROAD.rise) / 2
    for (const lateral of [-side, side]) {
      const edge = onRoad(mid, lateral)
      kit.place('parapet', box(0.8, 1.2, length + 0.3), at(edge.x, height + 0.6, edge.z, ROAD_TURN, climb))
      kit.place('trim', box(0.95, 0.16, length + 0.3), at(edge.x, height + 1.28, edge.z, ROAD_TURN, climb))
    }
  }

  const lamps = [26, 44, 80, 102, 124, 168, 192, 216, 266, 290, 314, 338]
  for (const s of lamps) {
    for (const lateral of [-side, side]) {
      const p = onRoad(s, lateral)
      lantern(kit, fx, p.x, roadHeight(s) + 1.36, p.z, 2.8)
    }
  }
}

// --- the gate -----------------------------------------------------------------

function archShape(halfWidth: number, spring: number, outer: number, height: number) {
  const shape = new Shape()
  shape.moveTo(-outer, 0)
  shape.lineTo(-halfWidth, 0)
  shape.lineTo(-halfWidth, spring)
  shape.absarc(0, spring, halfWidth, Math.PI, 0, true)
  shape.lineTo(halfWidth, 0)
  shape.lineTo(outer, 0)
  shape.lineTo(outer, height)
  shape.lineTo(-outer, height)
  shape.closePath()
  return shape
}

function archRing(inner: number, outer: number, spring: number) {
  const shape = new Shape()
  shape.moveTo(-outer, 0)
  shape.lineTo(-outer, spring)
  shape.absarc(0, spring, outer, Math.PI, 0, true)
  shape.lineTo(outer, 0)
  shape.lineTo(inner, 0)
  shape.lineTo(inner, spring)
  shape.absarc(0, spring, inner, 0, Math.PI, false)
  shape.lineTo(-inner, 0)
  shape.closePath()
  return shape
}

function merlons(kit: Kit, from: number, to: number, y: number, z: number, step = 2.7) {
  for (let x = from; x <= to; x += step) kit.add('wall', box(1.5, 1.8, 1.0), x, y + 0.9, z)
}

function window_(kit: Kit, frame: Matrix4, x: number, y: number, width: number, height: number, lit: boolean, warm: Color) {
  kit.place('trim', box(width + 0.4, height + 0.4, 0.3), local(frame, x, y, 0.05))
  kit.place(lit ? 'window' : 'dark', box(width, height, 0.3), local(frame, x, y, 0.12), lit ? warm : undefined)
}

function roundTower(
  kit: Kit,
  fx: Fixtures,
  x: number,
  z: number,
  radius: number,
  top: number,
  base: number,
  rng: () => number,
  foot = GATE.level,
) {
  const height = top - base
  kit.add('wall', cylinder(radius, radius * 1.08, height, 36), x, base + height / 2, z)
  kit.add('trim', cylinder(radius * 1.12, radius * 1.22, 3, 36), x, foot + 1.5, z)
  for (const band of [0.35, 0.68]) {
    kit.add('trim', cylinder(radius * 1.04, radius * 1.04, 0.45, 36), x, foot + (top - foot) * band, z)
  }
  kit.add('trim', cylinder(radius * 1.14, radius * 1.0, 1.5, 36), x, top + 0.75, z)
  kit.add('trim', cylinder(radius * 1.14, radius * 1.14, 0.5, 36), x, top + 1.75, z)
  const ring = Math.round(radius * 3)
  for (let i = 0; i < ring; i++) {
    const angle = (i / ring) * Math.PI * 2
    kit.add('wall', box(1.25, 1.7, 0.75), x + Math.sin(angle) * radius * 1.08, top + 2.85, z + Math.cos(angle) * radius * 1.08, angle)
  }
  const roof = radius * 2.3
  kit.add('roof', cone(radius * 1.24, roof, 36), x, top + 2.1 + roof / 2, z)
  kit.add('gold', cylinder(0.1, 0.1, 3, 6), x, top + 2.1 + roof + 1.2, z)
  kit.add('gold', cone(0.32, 0.9, 8), x, top + 2.1 + roof + 0.3, z)
  fx.pennants.push(new Vector3(x, top + 2.1 + roof + 2.6, z))
  const warm = new Color('#ffb25e').multiplyScalar(3)
  for (const level of [0.3, 0.55, 0.8]) {
    const y = foot + (top - foot) * level
    for (const angle of [-0.55, 0, 0.55]) {
      const frame = at(x + Math.sin(angle) * radius * 1.02, y, z + Math.cos(angle) * radius * 1.02, angle)
      if (angle === 0 && level > 0.4 && rng() < 0.8) window_(kit, frame, 0, 0, 0.9, 1.8, true, warm)
      else kit.place('dark', box(0.32, 1.6, 0.3), local(frame, 0, 0, 0.05))
    }
  }
}

function squareTower(kit: Kit, fx: Fixtures, x: number, z: number, width: number, top: number, base: number) {
  const height = top - base
  kit.add('wall', box(width, height, width), x, base + height / 2, z)
  kit.add('trim', box(width + 0.8, 0.7, width + 0.8), x, top + 0.35, z)
  for (const dx of [-1, -0.34, 0.34, 1]) {
    kit.add('wall', box(1.4, 1.7, 0.8), x + (dx * (width - 1.4)) / 2, top + 1.55, z + width / 2)
  }
  kit.add('roof', pyramid(width + 1.6, width * 0.95), x, top + 0.7 + (width * 0.95) / 2, z)
  kit.add('gold', cone(0.3, 1.4, 6), x, top + 0.7 + width * 0.95 + 0.6, z)
  fx.pennants.push(new Vector3(x, top + 0.7 + width * 0.95 + 2.4, z))
  const warm = new Color('#ffb860').multiplyScalar(2.6)
  const frame = at(x, 0, z + width / 2 + 0.02)
  window_(kit, frame, -width * 0.2, GATE.level + height * 0.25, 0.9, 1.8, true, warm)
  window_(kit, frame, width * 0.2, GATE.level + height * 0.25, 0.9, 1.8, false, warm)
  window_(kit, frame, 0, GATE.level + height * 0.4, 1, 2, true, warm)
}

function gate(kit: Kit, fx: Fixtures, rng: () => number) {
  const gx = GATE.x
  const level = GATE.level
  const wall = GATE.wall
  const top = level + GATE.height
  const deep = level - 26

  kit.add('floor', box(44, 1.6, 16), gx, level - 0.8, wall + 9)
  kit.add('wall', box(260, top - deep, 8), gx + 10, (top + deep) / 2, wall - 4)
  kit.add('trim', box(260, 0.7, 8.8), gx + 10, top - 0.35, wall - 3.6)
  kit.add('trim', box(260, 0.5, 0.5), gx + 10, level + 2.5, wall + 0.2)
  merlons(kit, gx - 118, gx + 138, top, wall - 0.3)

  // gatehouse with its arch, voussoirs and portcullis
  const front = wall + 3.5
  const depth = 12
  const span = 4.6
  const spring = 7.2
  kit.add('wall', extrude(archShape(span, spring, 12, 21), depth), gx, level, front - depth)
  kit.add('trim', extrude(archRing(span, span + 0.95, spring), 0.6), gx, level, front)
  kit.add('trim', box(1.3, 1.7, 0.9), gx, level + spring + span + 0.7, front + 0.4)
  kit.add('window', box(span * 2, spring + span, 0.2), gx, level + (spring + span) / 2, front - depth + 0.6, 0, new Color('#ffcf8a').multiplyScalar(2.2))
  for (let x = -span + 0.5; x < span; x += 0.92) {
    const crown = spring + Math.sqrt(Math.max(0, span * span - x * x))
    const height = crown - spring - 0.6
    if (height <= 0.3) continue
    kit.add('iron', box(0.2, height, 0.2), gx + x, level + spring + 0.6 + height / 2, front - 0.8)
    kit.add('iron', cone(0.13, 0.45, 4).rotateX(Math.PI), gx + x, level + spring + 0.4, front - 0.8)
  }
  for (const y of [spring + 1, spring + 2.2, spring + 3.4]) {
    const half = Math.sqrt(Math.max(0, span * span - (y - spring) ** 2)) - 0.1
    kit.add('iron', box(half * 2, 0.18, 0.18), gx, level + y, front - 0.8)
  }
  kit.add('trim', box(25, 0.9, depth + 1.4), gx, level + 21.45, front - depth / 2)
  merlons(kit, gx - 11.2, gx + 11.2, level + 21.9, front - 0.1, 2.5)
  const warm = new Color('#ffb860').multiplyScalar(2.8)
  const face = at(gx, level, front)
  window_(kit, face, -4.2, 16.2, 1.1, 2.4, true, warm)
  window_(kit, face, 4.2, 16.2, 1.1, 2.4, true, warm)
  kit.add('gold', cylinder(1.7, 1.7, 0.35, 40).rotateX(Math.PI / 2), gx, level + 16.4, front + 0.2)
  kit.add('enamel', cylinder(1.3, 1.3, 0.4, 40).rotateX(Math.PI / 2), gx, level + 16.4, front + 0.24)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2
    kit.place('gold', box(0.22, 0.9, 0.2), at(gx + Math.sin(angle) * 0.62, level + 16.4 + Math.cos(angle) * 0.62, front + 0.48, 0, 0, -angle))
  }
  fx.banners.push({ at: new Vector3(gx - 8.6, level + 19.6, front + 0.25), rotation: 0 })
  fx.banners.push({ at: new Vector3(gx + 8.6, level + 19.6, front + 0.25), rotation: 0 })

  for (const side of [-1, 1]) {
    roundTower(kit, fx, gx + side * 17.5, wall + 1, 6, level + 27, deep, rng)
    fx.banners.push({ at: new Vector3(gx + side * 17.5, level + 24.5, wall + 1 + 6.6), rotation: 0 })
    const bx = gx + side * 9.5
    const bz = wall + 12
    kit.add('trim', box(1.6, 2.4, 1.6), bx, level + 1.2, bz)
    kit.add('trim', box(2, 0.3, 2), bx, level + 2.55, bz)
    kit.add('iron', cylinder(1.15, 0.55, 0.8, 20), bx, level + 3.1, bz)
    fx.braziers.push(new Vector3(bx, level + 3.3, bz))
  }

  squareTower(kit, fx, gx - 58, wall + 2, 11, level + 24, deep)
  squareTower(kit, fx, gx + 66, wall + 2, 11, level + 24, deep)
  roundTower(kit, fx, gx - 112, wall + 1, 6.5, level + 22, deep, rng)
  roundTower(kit, fx, gx + 124, wall + 1, 6.5, level + 22, deep, rng)
}

// --- the city behind the wall -------------------------------------------------

const PLASTER = ['#efe3c8', '#e6cf9f', '#dcd6ca', '#e8cdb8', '#d9dcc8']
const TILES = ['#a85a3c', '#5d6680', '#8a3f34', '#4f8478', '#7a6a4c', '#94503a']

function house(kit: Kit, fx: Fixtures, x: number, z: number, rng: () => number, chimneys: { count: number }) {
  const ground = cityGround(x, z)
  const width = 6 + rng() * 5
  const depth = 6 + rng() * 3
  const floors = 2 + Math.floor(rng() * 3)
  const height = floors * 2.7 + 0.6
  const yaw = (rng() - 0.5) * 0.5 + (rng() < 0.3 ? Math.PI / 2 : 0)
  const frame = at(x, ground, z, yaw)
  const plaster = PLASTER[Math.floor(rng() * PLASTER.length)]!
  kit.place('wall', box(width + 0.12, 6.7, depth + 0.12), local(frame, 0, -0.65, 0))
  kit.place('plaster', box(width, height - 2.8, depth), local(frame, 0, 2.8 + (height - 2.8) / 2 - 0.2, 0), plaster)
  const pitch = depth * (0.55 + rng() * 0.25)
  kit.place('roofHouse', gable(width, depth, pitch), local(frame, 0, height - 0.2, 0), TILES[Math.floor(rng() * TILES.length)]!)
  kit.place('plaster', gableEnds(width, depth, pitch), local(frame, 0, height - 0.2, 0), plaster)
  if (rng() < 0.6) {
    const cx = (rng() - 0.5) * width * 0.5
    kit.place('trim', box(0.8, 3.2, 0.8), local(frame, cx, height + pitch * 0.5, -depth * 0.12))
    if (chimneys.count > 0 && rng() < 0.45) {
      chimneys.count--
      fx.chimneys.push(new Vector3(0, 0, 0).applyMatrix4(local(frame, cx, height + pitch * 0.5 + 1.7, -depth * 0.12)))
    }
  }
  const columns = Math.max(1, Math.floor(width / 2.4))
  for (let f = 1; f < floors; f++) {
    for (let c = 0; c < columns; c++) {
      const wx = -width / 2 + (width / columns) * (c + 0.5)
      const lit = rng() < 0.42
      const glow = new Color('#ffbf6a').multiplyScalar(1.6 + rng() * 1.6)
      kit.place(lit ? 'window' : 'dark', box(0.8, 1.15, 0.12), local(frame, wx, 1.4 + f * 2.7, depth / 2 + 0.02), lit ? glow : undefined)
    }
  }
}

function spire(kit: Kit, fx: Fixtures, x: number, z: number, base: number) {
  // cathedral: nave along z, a tower in front with an eight-sided spire
  const nave = { width: 17, length: 44, height: 19 }
  kit.add('wall', box(nave.width, nave.height + 6, nave.length), x, base - 3 + (nave.height + 6) / 2, z - nave.length / 2)
  kit.place('roof', gable(nave.length, nave.width, 10, 0.6), at(x, base + nave.height, z - nave.length / 2, Math.PI / 2))
  for (let i = 0; i < 6; i++) {
    const wz = z - 6 - i * 6.4
    for (const side of [-1, 1]) {
      const frame = at(x + (side * nave.width) / 2 + side * 0.02, base, wz, (side * Math.PI) / 2)
      window_(kit, frame, 0, 10, 1.6, 5.5, true, new Color('#ffcf7a').multiplyScalar(2.4))
      kit.place('trim', box(1.4, nave.height - 2, 1.6), local(frame, 3.2, (nave.height - 2) / 2, 0.6))
    }
  }
  const tower = 11
  const towerTop = base + 46
  kit.add('wall', box(tower, towerTop - base + 6, tower), x, (towerTop + base - 6) / 2, z + tower / 2 - 1)
  kit.add('trim', box(tower + 1, 0.8, tower + 1), x, towerTop + 0.4, z + tower / 2 - 1)
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    kit.add('wall', cylinder(0.9, 0.9, 5, 10), x + (cx * tower) / 2, towerTop + 2.5, z + tower / 2 - 1 + (cz * tower) / 2)
    kit.add('roof', cone(1.2, 4, 10), x + (cx * tower) / 2, towerTop + 7, z + tower / 2 - 1 + (cz * tower) / 2)
  }
  kit.add('roof', cone(tower * 0.62, 30, 8), x, towerTop + 0.8 + 15, z + tower / 2 - 1)
  kit.add('gold', cylinder(0.14, 0.14, 4, 6), x, towerTop + 0.8 + 30 + 1.6, z + tower / 2 - 1)
  fx.pennants.push(new Vector3(x, towerTop + 0.8 + 30 + 3.4, z + tower / 2 - 1))
  const face = at(x, base, z + tower - 1 + 0.02)
  window_(kit, face, 0, 31, 1.6, 4.5, true, new Color('#ffc874').multiplyScalar(1.6))
  kit.add('window', cylinder(2.4, 2.4, 0.3, 32).rotateX(Math.PI / 2), x, base + 20, z + tower - 0.9, 0, new Color('#ffc778').multiplyScalar(2.6))
  kit.add('trim', cylinder(2.9, 2.9, 0.3, 32).rotateX(Math.PI / 2), x, base + 20, z + tower - 1.05)
  window_(kit, face, 0, 9, 3.6, 7, true, new Color('#ffbf6a').multiplyScalar(2.2))
}

function keep(kit: Kit, fx: Fixtures, x: number, z: number, rng: () => number) {
  const base = cityGround(x, z)
  kit.add('wall', box(30, 28, 22), x, base + 10, z)
  kit.add('trim', box(31, 0.8, 23), x, base + 24.4, z)
  merlons(kit, x - 14, x + 14, base + 24.8, z + 11, 2.6)
  for (const [dx, dz, r, h] of [[-15, 11, 5, 30], [15, 11, 5, 27], [-15, -11, 4.5, 25], [15, -11, 4.5, 25], [4, -2, 6.5, 38]] as const) {
    roundTower(kit, fx, x + dx, z + dz, r, base + h, base - 4, rng, base)
  }
}

function town(kit: Kit, fx: Fixtures, rng: () => number) {
  const chimneys = { count: 16 }
  const cathedral = { x: GATE.x + 46, z: GATE.wall - 70 }
  const castle = { x: GATE.x - 34, z: GATE.wall - 140 }
  for (let z = GATE.wall - 14; z > GATE.wall - 190; z -= 10.5) {
    for (let x = GATE.x - 105; x < GATE.x + 120; x += 9.6) {
      const hx = x + (rng() - 0.5) * 4
      const hz = z + (rng() - 0.5) * 4
      if (rng() < 0.16) continue
      if (Math.abs(hx - cathedral.x) < 16 && hz < cathedral.z + 14 && hz > cathedral.z - 52) continue
      if (Math.abs(hx - castle.x) < 26 && Math.abs(hz - castle.z) < 22) continue
      house(kit, fx, hx, hz, rng, chimneys)
    }
  }
  spire(kit, fx, cathedral.x, cathedral.z, cityGround(cathedral.x, cathedral.z))
  keep(kit, fx, castle.x, castle.z, rng)
  for (const [x, z, h] of [
    [GATE.x - 70, GATE.wall - 60, 26],
    [GATE.x + 95, GATE.wall - 40, 24],
    [GATE.x + 10, GATE.wall - 110, 30],
  ] as const) {
    roundTower(kit, fx, x, z, 3.4, cityGround(x, z) + h, cityGround(x, z) - 4, rng, cityGround(x, z))
  }
}

export function architecture(kit: Kit, seed = 1931): Fixtures {
  const fx: Fixtures = { lamps: [], braziers: [], chimneys: [], banners: [], pennants: [] }
  const rng = random(seed)
  terrace(kit, fx)
  causeway(kit, fx)
  gate(kit, fx, rng)
  town(kit, fx, rng)
  return fx
}
