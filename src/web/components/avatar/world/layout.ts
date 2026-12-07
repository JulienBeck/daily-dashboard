// Where things stand. The figure is at the origin looking towards +z (the
// camera); the causeway leaves the terrace behind it and climbs in three
// flights to the gatehouse, slightly to the right so the figure never hides
// the gate.

export const PLAZA = { level: -0.3, back: -6.6, front: 12, half: 46 }

export const ROAD = {
  from: { x: 0.5, z: PLAZA.back },
  to: { x: 54, z: -352 },
  width: 13,
  rise: 0.2,
  run: 0.6,
  flights: [62, 150, 248],
  steps: 12,
}

const dx = ROAD.to.x - ROAD.from.x
const dz = ROAD.to.z - ROAD.from.z
export const ROAD_LENGTH = Math.hypot(dx, dz)
const dir = { x: dx / ROAD_LENGTH, z: dz / ROAD_LENGTH }

/** Rotation about y that turns local -z into the direction of the causeway. */
export const ROAD_TURN = Math.atan2(-dir.x, -dir.z)

/** Point on the causeway: s metres along it, lateral metres to its right. */
export function onRoad(s: number, lateral = 0): { x: number; z: number } {
  return {
    x: ROAD.from.x + dir.x * s - dir.z * lateral,
    z: ROAD.from.z + dir.z * s + dir.x * lateral,
  }
}

/** Height of the causeway surface s metres along it. */
export function roadHeight(s: number): number {
  let height = PLAZA.level
  for (const start of ROAD.flights) {
    const climbed = Math.floor((s - start) / ROAD.run) + 1
    height += ROAD.rise * Math.max(0, Math.min(ROAD.steps, climbed))
  }
  return height
}

export const GATE = {
  x: ROAD.to.x,
  level: roadHeight(ROAD_LENGTH),
  /** Front face of the city wall; the gatehouse and its towers stand proud of it. */
  wall: -358,
  height: 14,
}

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function bumps(x: number, z: number): number {
  return (
    Math.sin(x * 0.031 + 1.3) * Math.cos(z * 0.027 - 0.4) * 4 +
    Math.sin(x * 0.083 - z * 0.061) * 1.6 +
    Math.cos(x * 0.17 + z * 0.13) * 0.6
  )
}

/** The city hill behind the wall: rises steeply towards the keep. */
export function cityGround(x: number, z: number): number {
  const climb = Math.max(0, GATE.wall - 6 - z) * 0.13
  const shoulder = 1 - smooth(70, 160, Math.abs(x - GATE.x - 10)) * 0.55
  return GATE.level + climb * shoulder + bumps(x, z) * 0.35
}

/** Everything outside: a valley under the causeway, hills to both sides. */
export function terrain(x: number, z: number): number {
  const valley = -16 + bumps(x, z)
  const sides = smooth(70, 190, Math.abs(x - GATE.x)) * (30 + bumps(z, x) * 2) * smooth(-20, -120, z)
  const behind = z < GATE.wall - 6 ? cityGround(x, z) : -Infinity
  return Math.max(valley + sides, behind)
}
