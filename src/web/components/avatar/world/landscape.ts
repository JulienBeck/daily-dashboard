import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { random } from '../../../seasonDecor.js'
import { GATE, onRoad, ROAD, ROAD_LENGTH, roadHeight, terrain } from './layout.js'
import { cone, cylinder, type Kit, paintMaterial, planar, type Shared } from './paint.js'
import type { Look } from './palette.js'

export function ground(kit: Kit) {
  const plane = new PlaneGeometry(1300, 900, 220, 150)
  plane.rotateX(-Math.PI / 2)
  plane.translate(80, 0, -435)
  const position = plane.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    position.setY(i, terrain(position.getX(i), position.getZ(i)))
  }
  plane.computeVertexNormals()
  kit.add('ground', planar(plane))
}

function conifer(): BufferGeometry {
  const parts = [
    cylinder(0.18, 0.28, 2.2, 6).translate(0, 1.1, 0),
    cone(2.3, 4.2, 9).translate(0, 3.6, 0),
    cone(1.8, 3.6, 9).translate(0, 5.6, 0),
    cone(1.2, 3.0, 9).translate(0, 7.5, 0),
  ]
  for (const part of parts) {
    const count = part.getAttribute('position').count
    part.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
  }
  // darken the trunk through its vertex colour
  const trunk = parts[0]!.getAttribute('color')
  for (let i = 0; i < trunk.count; i++) trunk.setXYZ(i, 0.45, 0.32, 0.25)
  return mergeGeometries(parts, false)!
}

const inCity = (x: number, z: number) => x > GATE.x - 128 && x < GATE.x + 142 && z < GATE.wall - 4

export function forest(material: Material, look: Look, seed = 77): InstancedMesh {
  const rng = random(seed)
  const spots: { x: number; y: number; z: number; s: number }[] = []
  for (let i = 0; i < 4000 && spots.length < 1200; i++) {
    const x = -320 + rng() * 760
    const z = -30 - rng() * 700
    const y = terrain(x, z)
    if (inCity(x, z) || y < -6) continue
    if (Math.abs(x - GATE.x) < 60 && z > GATE.wall) continue
    spots.push({ x, y, z, s: 0.9 + rng() * 0.9 })
  }
  const mesh = new InstancedMesh(conifer(), material, spots.length)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const tint = new Color()
  const base = new Color(look.foliage)
  spots.forEach((spot, i) => {
    turn.setFromAxisAngle(new Vector3(0, 1, 0), rng() * Math.PI * 2)
    matrix.compose(new Vector3(spot.x, spot.y - 0.4, spot.z), turn, new Vector3(spot.s, spot.s * (0.9 + rng() * 0.4), spot.s))
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, tint.copy(base).multiplyScalar(0.75 + rng() * 0.5))
  })
  mesh.name = 'forest'
  mesh.receiveShadow = false
  return mesh
}

// --- broad-leaved trees ---------------------------------------------------------

/** A crown of a few overlapping lumps, about two units across; each facet a small dab of its own tone, lighter on top. */
function crown(): BufferGeometry {
  const rng = random(5)
  const lumps: [number, number, number, number][] = [
    [0, 0, 0, 0.72],
    [0.5, -0.18, 0.22, 0.52],
    [-0.48, -0.12, -0.24, 0.52],
    [0.12, 0.34, -0.3, 0.48],
    [-0.22, -0.26, 0.48, 0.46],
    [0.3, 0.12, -0.55, 0.42],
  ]
  const parts = lumps.map(([x, y, z, r]) => {
    const part = planar(new IcosahedronGeometry(r, r > 0.6 ? 3 : 2)).translate(x, y, z)
    const position = part.getAttribute('position')
    const colours = new Float32Array(position.count * 3)
    for (let face = 0; face < position.count; face += 3) {
      const height = (position.getY(face) + position.getY(face + 1) + position.getY(face + 2)) / 3
      const tone = 0.74 + 0.3 * Math.min(1, Math.max(0, (height + 0.8) / 1.6)) + (rng() - 0.5) * 0.14
      colours.fill(tone, face * 3, face * 3 + 9)
    }
    part.setAttribute('color', new BufferAttribute(colours, 3))
    return part
  })
  return mergeGeometries(parts, false)!
}

function trunk(): BufferGeometry {
  const geometry = cylinder(0.5, 1, 1, 7).translate(0, 0.5, 0)
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3))
  return geometry
}

interface Tree {
  x: number
  y: number
  z: number
  /** Height of the crown's middle. */
  top: number
  radius: number
}

/**
 * The trees that show the season most: an avenue down both sides of the
 * causeway, rooted in the valley and tall enough to rise above its parapets.
 * None in winter.
 */
export function grove(look: Look, uniforms: Shared, seed = 31): Group | null {
  if (!look.trees) return null
  const rng = random(seed)
  const trees: Tree[] = []
  for (let s = 84; s < ROAD_LENGTH - 14; s += 12 + rng() * 6) {
    for (const side of [-1, 1]) {
      const lateral = side * (ROAD.width / 2 + 6 + rng() * 6)
      const along = s + (rng() - 0.5) * 5
      const radius = 3.4 + rng() * 1.4
      const top = roadHeight(along) + 2 + rng() * 3
      if (rng() < 0.12) continue
      const { x, z } = onRoad(along, lateral)
      trees.push({ x, y: terrain(x, z), z, top, radius })
    }
  }

  const crowns = new InstancedMesh(crown(), paintMaterial({ pattern: 'plain', colour: '#ffffff', snowy: false }, uniforms), trees.length)
  const trunks = new InstancedMesh(trunk(), paintMaterial({ pattern: 'plain', colour: look.trees.trunk, snowy: false }, uniforms), trees.length)
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const tint = new Color()
  const palette = look.trees.crowns.map((hex) => new Color(hex))
  trees.forEach((tree, i) => {
    turn.setFromAxisAngle(up, rng() * Math.PI * 2)
    const r = tree.radius
    matrix.compose(new Vector3(tree.x, tree.top, tree.z), turn, new Vector3(r * (0.95 + rng() * 0.15), r * (0.85 + rng() * 0.2), r))
    crowns.setMatrixAt(i, matrix)
    crowns.setColorAt(i, tint.copy(palette[Math.floor(rng() * palette.length)]!).multiplyScalar(0.9 + rng() * 0.2))
    const length = tree.top - r * 0.3 - tree.y
    matrix.compose(new Vector3(tree.x, tree.y - 0.3, tree.z), turn, new Vector3(r * 0.09, length + 0.3, r * 0.09))
    trunks.setMatrixAt(i, matrix)
  })
  crowns.name = 'tree-crowns'
  trunks.name = 'tree-trunks'
  const group = new Group()
  group.name = 'trees'
  group.add(trunks, crowns)
  return group
}

/** Far ranges as a painted backdrop: lit from the left, hazed towards the sky. */
export function mountains(look: Look, seed = 9): Mesh {
  const rng = random(seed)
  const near = new Color(look.mountains.near)
  const far = new Color(look.mountains.far)
  const snow = new Color('#f2f4ff')
  const haze = new Color(look.fog.colour)
  const geometries: BufferGeometry[] = []
  const light = new Vector3(-0.7, 0.5, 0.3).normalize()
  for (const [distance, tone, tall] of [
    [1500, far, 1.9],
    [1050, near, 1.2],
  ] as const) {
    const positions: number[] = []
    const colours: number[] = []
    const ridge: Vector3[] = []
    for (let x = -1800; x <= 2000; x += 30) {
      const h =
        (60 + 70 * Math.abs(Math.sin(x * 0.0029 + distance)) + 55 * Math.abs(Math.sin(x * 0.0083 + 2.1)) + rng() * 28) * tall
      ridge.push(new Vector3(x, h - 30, -distance - rng() * 60))
    }
    for (let i = 0; i < ridge.length - 1; i++) {
      const a = ridge[i]!
      const b = ridge[i + 1]!
      // a valley point between two peaks gives each slope its own facet
      const v = new Vector3((a.x + b.x) / 2, Math.min(a.y, b.y) - 18 - rng() * 30, (a.z + b.z) / 2 + 25)
      const floorA = new Vector3(a.x, -40, a.z + 40)
      const floorB = new Vector3(b.x, -40, b.z + 40)
      const tris = [
        [a, v, floorA],
        [v, b, floorB],
        [v, floorB, floorA],
        [a, b, v],
      ]
      for (const tri of tris) {
        const n = new Vector3().subVectors(tri[1]!, tri[0]!).cross(new Vector3().subVectors(tri[2]!, tri[0]!)).normalize()
        if (n.z < 0) n.negate()
        const lit = 0.62 + 0.55 * Math.max(0, n.dot(light))
        for (const p of tri) {
          positions.push(p.x, p.y, p.z)
          const height = Math.max(0, Math.min(1, (p.y + 40) / (200 * tall)))
          const c = tone.clone().multiplyScalar(lit)
          c.lerp(snow.clone().multiplyScalar(lit * 0.95), Math.max(0, height - 0.55) * 2.2 * look.mountains.snow)
          c.lerp(haze, 0.25 + (distance > 700 ? 0.25 : 0) + (1 - height) * 0.3)
          colours.push(c.r, c.g, c.b)
        }
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3))
    geometries.push(geometry)
  }
  const merged = mergeGeometries(geometries, false)!
  const mesh = new Mesh(merged, new MeshBasicMaterial({ vertexColors: true, fog: false }))
  mesh.name = 'mountains'
  mesh.renderOrder = -5
  return mesh
}
