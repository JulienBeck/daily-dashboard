import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  type Shape,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE } from './glsl.js'

// Hand-painted look without a single texture file: every surface is shaded
// from its position in metres (the "paint" attribute), so blocks, shingles and
// planks keep the same size on every wall, tower and roof.

export const PATTERN = {
  plain: 0,
  ashlar: 1,
  flags: 2,
  shingles: 3,
  planks: 4,
  metal: 5,
  ground: 6,
  timber: 7,
} as const

export type Pattern = keyof typeof PATTERN

export interface Shared {
  uSnow: { value: number }
  uSnowColour: { value: Color }
  uTime: { value: number }
}

export const shared = (snow: number): Shared => ({
  uSnow: { value: snow },
  uSnowColour: { value: new Color('#eef3ff') },
  uTime: { value: 0 },
})

export interface PaintOptions {
  pattern: Pattern
  colour: string
  accent?: string
  size?: [number, number]
  roughness?: number
  metalness?: number
  snowy?: boolean
}

const FRAGMENT = /* glsl */ `
uniform float uSnow;
uniform vec3 uSnowColour;
uniform vec3 uAccent;
uniform vec2 uSize;
varying vec2 vPaint;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
${NOISE}

vec4 blocks(vec2 uv, vec2 size, float mortar, float stagger) {
  vec2 p = uv / size;
  float row = floor(p.y);
  p.x += stagger * mod(row, 2.0) + hash12(vec2(row, 3.1)) * 0.3;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 d = min(f, 1.0 - f) * size;
  float edge = min(d.x, d.y);
  float inside = smoothstep(mortar * 0.5, mortar * 0.5 + 0.025, edge);
  return vec4(hash12(cell + vec2(0.37, row * 1.7)), inside, f.y, edge);
}

vec3 masonry(vec3 base, vec2 uv, vec2 size, float mortar, float relief) {
  vec2 warp = vec2(fbm3(uv * 1.3), fbm3(uv * 1.3 + 4.2)) - 0.5;
  vec4 b = blocks(uv + warp * 0.08, size, mortar, 0.5);
  float tone = 0.8 + b.x * 0.32;
  vec3 col = base * tone;
  col *= mix(vec3(0.96, 1.0, 1.05), vec3(1.06, 1.0, 0.92), hash12(vec2(b.x * 91.0, 2.0)));
  col *= 1.0 + relief * (smoothstep(0.62, 1.0, b.z) - (1.0 - smoothstep(0.0, 0.35, b.z)));
  col += base * 0.2 * (1.0 - smoothstep(0.0, 0.06, b.w - mortar * 0.5)) * b.y;
  float n = fbm(uv * vec2(1.2, 2.4));
  col *= 0.78 + 0.36 * n;
  col *= 0.94 + 0.12 * vnoise(uv * 8.0);
  return mix(uAccent * (0.75 + 0.5 * n), col, b.y);
}

vec3 shingles(vec3 base, vec2 uv, vec2 size) {
  float row = floor(uv.y / size.y);
  float fy = fract(uv.y / size.y);
  float x = uv.x / size.x + 0.5 * mod(row, 2.0);
  float cell = floor(x);
  float fx = fract(x);
  float tone = 0.78 + 0.36 * hash12(vec2(cell, row));
  vec3 col = base * tone;
  float lip = length(vec2((fx - 0.5) * 1.4, fy * 2.2));
  col *= mix(1.18, 0.72, smoothstep(0.15, 1.0, fy));
  col *= 1.0 - 0.3 * smoothstep(0.85, 1.0, lip) * step(fy, 0.5);
  float gap = smoothstep(0.0, 0.06, min(fx, 1.0 - fx));
  col = mix(uAccent, col, gap);
  col *= 0.84 + 0.3 * fbm(uv * 1.8);
  return col;
}

vec3 planks(vec3 base, vec2 uv, vec2 size) {
  float row = floor(uv.y / size.y);
  float fy = fract(uv.y / size.y);
  float tone = 0.78 + 0.34 * hash12(vec2(row, 5.0));
  float grain = fbm(vec2(uv.x * 0.5 + row * 7.0, uv.y * 12.0));
  vec3 col = base * tone * (0.72 + 0.5 * grain);
  col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.1, min(fy, 1.0 - fy)));
  return col;
}

vec3 timber(vec3 base, vec2 uv) {
  // plaster panels framed by dark beams: posts, rails and the odd brace
  float post = abs(fract(uv.x / 1.7) - 0.5) * 1.7;
  float rail = abs(fract(uv.y / 2.6 + 0.08) - 0.5) * 2.6;
  float cellX = floor(uv.x / 1.7);
  float cellY = floor(uv.y / 2.6 + 0.08);
  vec2 local = vec2(fract(uv.x / 1.7), fract(uv.y / 2.6 + 0.08));
  float brace = hash12(vec2(cellX, cellY)) > 0.55 ? abs(local.x - local.y) * 1.7 : 9.0;
  float beam = min(min(post, rail), brace);
  float wood = 1.0 - smoothstep(0.1, 0.13, beam);
  float n = fbm(uv * 1.6);
  vec3 plaster = base * (0.86 + 0.26 * n);
  plaster *= 1.0 - 0.18 * (1.0 - smoothstep(0.1, 0.35, beam));
  vec3 beamCol = uAccent * (0.75 + 0.5 * fbm(uv * vec2(6.0, 0.8)));
  return mix(plaster, beamCol, wood);
}

vec3 paintSurface(vec3 base) {
  vec2 uv = vPaint;
  vec3 col = base;
#if PATTERN == 1
  col = masonry(base, uv, uSize, 0.06, 0.18);
#elif PATTERN == 2
  col = masonry(base, uv, uSize, 0.07, 0.08);
#elif PATTERN == 3
  col = shingles(base, uv, uSize);
#elif PATTERN == 4
  col = planks(base, uv, uSize);
#elif PATTERN == 5
  col = base * (0.8 + 0.4 * fbm(uv * 4.0));
#elif PATTERN == 6
  col = base * (0.78 + 0.44 * fbm(vWorldPos.xz * 0.08));
#elif PATTERN == 7
  col = timber(base, uv);
#else
  col = base * (0.88 + 0.24 * fbm(uv * 1.5));
#endif
  col *= 0.9 + 0.2 * vnoise(vWorldPos.xz * 0.035 + vWorldPos.y * 0.02);
#ifdef SNOWY
  float drift = vnoise3(vWorldPos * 1.1) * 0.6 + vnoise3(vWorldPos * 0.19) * 0.4;
  float cover = smoothstep(0.42, 0.66, vWorldNormal.y + (drift - 0.5) * 0.6);
  cover *= mix(1.0, smoothstep(0.22, 0.42, drift), smoothstep(0.8, 1.0, vWorldNormal.y) * 0.6) * uSnow;
  col = mix(col, uSnowColour * (0.88 + 0.14 * drift), cover);
#endif
  return col;
}
`

const VERTEX_HEAD = /* glsl */ `
attribute vec2 paint;
varying vec2 vPaint;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
`

const VERTEX_BODY = /* glsl */ `
vPaint = paint;
vec4 paintWorld = vec4(transformed, 1.0);
vec3 paintNormal = objectNormal;
#ifdef USE_INSTANCING
paintWorld = instanceMatrix * paintWorld;
paintNormal = mat3(instanceMatrix) * paintNormal;
#endif
paintWorld = modelMatrix * paintWorld;
vWorldPos = paintWorld.xyz;
vWorldNormal = normalize(mat3(modelMatrix) * paintNormal);
`

export function paintMaterial(options: PaintOptions, uniforms: Shared): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: options.colour,
    roughness: options.roughness ?? 0.92,
    metalness: options.metalness ?? 0,
    vertexColors: true,
  })
  const pattern = PATTERN[options.pattern]
  const snowy = options.snowy ?? true
  material.defines = { PATTERN: pattern, ...(snowy ? { SNOWY: 1 } : {}) }
  const accent = { value: new Color(options.accent ?? '#3b3330') }
  const size = { value: options.size ?? [0.9, 0.45] }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uAccent: accent, uSize: size })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_BODY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = paintSurface(diffuseColor.rgb);')
  }
  material.customProgramCacheKey = () => `paint-${pattern}-${snowy}`
  return material
}

// --- geometry with paint coordinates ---------------------------------------

function finish(geometry: BufferGeometry, paint: (p: Vector3, n: Vector3, u: number) => [number, number]): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  if (flat !== geometry) geometry.dispose()
  const position = flat.getAttribute('position')
  const normal = flat.getAttribute('normal')
  const uv = flat.getAttribute('uv')
  const data = new Float32Array(position.count * 2)
  const p = new Vector3()
  const n = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    const [u, v] = paint(p, n, uv ? uv.getX(i) : 0)
    data[i * 2] = u
    data[i * 2 + 1] = v
  }
  flat.setAttribute('paint', new BufferAttribute(data, 2))
  return flat
}

/** Box mapping in object space: walls run their rows horizontally, floors lie in x/z. */
export function planar(geometry: BufferGeometry): BufferGeometry {
  return finish(geometry, (p, n) => {
    const x = Math.abs(n.x)
    const y = Math.abs(n.y)
    const z = Math.abs(n.z)
    if (y >= x && y >= z) return [p.x, p.z]
    if (x >= z) return [p.z, p.y]
    return [p.x, p.y]
  })
}

export const box = (width: number, height: number, depth: number) => planar(new BoxGeometry(width, height, depth))

export function cylinder(top: number, bottom: number, height: number, segments = 28): BufferGeometry {
  const geometry = new CylinderGeometry(top, bottom, height, segments, 1, false)
  return finish(geometry, (p, n, u) => {
    if (Math.abs(n.y) > 0.9) return [p.x, p.z]
    const radius = Math.hypot(p.x, p.z)
    return [u * Math.PI * 2 * radius, p.y]
  })
}

/** Cone roof: u runs around the eaves (columns narrow towards the tip), v up the slope. */
export function cone(radius: number, height: number, segments = 28): BufferGeometry {
  const geometry = new ConeGeometry(radius, height, segments, 1, true)
  const slant = Math.hypot(radius, height)
  const around = Math.PI * 2 * radius
  return finish(geometry, (p, _n, u) => {
    const fromTip = Math.hypot(Math.hypot(p.x, p.z), height / 2 - p.y)
    return [u * around, slant - fromTip]
  })
}

/** Pyramid roof over a square: same mapping as the cone, four sides. */
export const pyramid = (width: number, height: number) => {
  const geometry = cone(width / Math.SQRT2, height, 4)
  geometry.rotateY(Math.PI / 4)
  return geometry
}

function triangles(positions: number[], paints: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  geometry.setAttribute('paint', new Float32BufferAttribute(paints, 2))
  return geometry
}

/** Gable roof along x: two slopes meeting at the ridge, v runs from eave to ridge. */
export function gable(width: number, depth: number, height: number, overhang = 0.45): BufferGeometry {
  const w = width / 2 + overhang
  const d = depth / 2 + overhang
  const h = height * (d / (depth / 2))
  const slope = Math.hypot(d, h)
  const positions: number[] = []
  const paints: number[] = []
  const quad = (a: number[], b: number[], c: number[], e: number[], pa: number[][]) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...e)
    paints.push(...pa[0]!, ...pa[1]!, ...pa[2]!, ...pa[0]!, ...pa[2]!, ...pa[3]!)
  }
  const base = height - h
  quad([-w, base, d], [w, base, d], [w, height, 0], [-w, height, 0], [[-w, 0], [w, 0], [w, slope], [-w, slope]])
  quad([w, base, -d], [-w, base, -d], [-w, height, 0], [w, height, 0], [[w, 0], [-w, 0], [-w, slope], [w, slope]])
  // undersides, so the overhang does not show the sky through it
  quad([-w, base, d], [-w, height, 0], [w, height, 0], [w, base, d], [[0, 0], [0, 0], [0, 0], [0, 0]])
  quad([w, base, -d], [w, height, 0], [-w, height, 0], [-w, base, -d], [[0, 0], [0, 0], [0, 0], [0, 0]])
  return triangles(positions, paints)
}

/** The triangular wall ends under a gable roof of the same size. */
export function gableEnds(width: number, depth: number, height: number): BufferGeometry {
  const w = width / 2
  const d = depth / 2
  return triangles(
    [w, 0, d, w, 0, -d, w, height, 0, -w, 0, -d, -w, 0, d, -w, height, 0],
    [d, 0, -d, 0, 0, height, -d, 0, d, 0, 0, height],
  )
}

export const extrude = (shape: Shape, depth: number) =>
  planar(new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 18 }))

// --- assembling ---------------------------------------------------------------

const matrix = new Matrix4()
const turn = new Quaternion()
const up = new Vector3(0, 1, 0)
const scale = new Vector3(1, 1, 1)

export class Kit {
  private parts = new Map<string, BufferGeometry[]>()

  add(key: string, geometry: BufferGeometry, x = 0, y = 0, z = 0, rotation = 0, tint?: string | Color): this {
    turn.setFromAxisAngle(up, rotation)
    matrix.compose(new Vector3(x, y, z), turn, scale)
    return this.place(key, geometry, matrix, tint)
  }

  place(key: string, geometry: BufferGeometry, transform: Matrix4, tint?: string | Color): this {
    geometry.applyMatrix4(transform)
    const colour = tint instanceof Color ? tint : new Color(tint ?? '#ffffff')
    const count = geometry.getAttribute('position').count
    const colours = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3)
    geometry.setAttribute('color', new BufferAttribute(colours, 3))
    if (!geometry.getAttribute('uv')) {
      geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2))
    }
    const list = this.parts.get(key) ?? []
    list.push(geometry)
    this.parts.set(key, list)
    return this
  }

  build(materials: Record<string, Material>, name: string): Group {
    const group = new Group()
    group.name = name
    for (const [key, list] of this.parts) {
      const material = materials[key]
      if (!material) throw new Error(`world: no material ${key}`)
      const merged = mergeGeometries(list, false)
      for (const geometry of list) geometry.dispose()
      if (!merged) throw new Error(`world: cannot merge ${key}`)
      const mesh = new Mesh(merged, material)
      mesh.name = `${name}-${key}`
      mesh.receiveShadow = true
      group.add(mesh)
    }
    this.parts.clear()
    return group
  }
}
