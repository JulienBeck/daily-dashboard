import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three'
import { random } from '../../../seasonDecor.js'
import { NOISE } from './glsl.js'

export interface Clock {
  uTime: { value: number }
}

export interface Lens {
  /** Pixels per metre at one metre distance, kept current on resize. */
  uScale: { value: number }
}

// --- glows and light pools ------------------------------------------------------

export interface Glow {
  at: Vector3
  size: number
  colour: Color
  phase: number
  flat?: boolean
  flicker?: number
}

const GLOW_VERTEX = /* glsl */ `
attribute vec2 corner;
attribute vec3 tint;
attribute float size;
attribute float phase;
attribute float lying;
attribute float flicker;
uniform float uTime;
varying vec2 vCorner;
varying vec3 vTint;
void main() {
  vCorner = corner;
  float wobble = 1.0 - flicker * (0.12 * sin(uTime * 7.3 + phase) + 0.08 * sin(uTime * 13.1 + phase * 2.3));
  vTint = tint * wobble;
  vec4 mv;
  if (lying > 0.5) {
    mv = modelViewMatrix * vec4(position + vec3(corner.x, 0.0, corner.y) * size, 1.0);
  } else {
    mv = modelViewMatrix * vec4(position, 1.0);
    mv.xy += corner * size;
  }
  gl_Position = projectionMatrix * mv;
}
`

const GLOW_FRAGMENT = /* glsl */ `
varying vec2 vCorner;
varying vec3 vTint;
void main() {
  float r = length(vCorner);
  float fall = pow(max(0.0, 1.0 - r), 2.2);
  gl_FragColor = vec4(vTint * fall, 1.0);
}
`

export function glows(list: readonly Glow[], clock: Clock): Mesh {
  const geometry = new BufferGeometry()
  const n = list.length
  const position = new Float32Array(n * 12)
  const corner = new Float32Array(n * 8)
  const tint = new Float32Array(n * 12)
  const size = new Float32Array(n * 4)
  const phase = new Float32Array(n * 4)
  const lying = new Float32Array(n * 4)
  const flicker = new Float32Array(n * 4)
  const index: number[] = []
  const corners = [-1, -1, 1, -1, 1, 1, -1, 1]
  list.forEach((glow, i) => {
    for (let k = 0; k < 4; k++) {
      position.set([glow.at.x, glow.at.y, glow.at.z], (i * 4 + k) * 3)
      corner.set([corners[k * 2]!, corners[k * 2 + 1]!], (i * 4 + k) * 2)
      tint.set([glow.colour.r, glow.colour.g, glow.colour.b], (i * 4 + k) * 3)
      size[i * 4 + k] = glow.size
      phase[i * 4 + k] = glow.phase
      lying[i * 4 + k] = glow.flat ? 1 : 0
      flicker[i * 4 + k] = glow.flicker ?? 1
    }
    const b = i * 4
    index.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('corner', new BufferAttribute(corner, 2))
  geometry.setAttribute('tint', new BufferAttribute(tint, 3))
  geometry.setAttribute('size', new BufferAttribute(size, 1))
  geometry.setAttribute('phase', new BufferAttribute(phase, 1))
  geometry.setAttribute('lying', new BufferAttribute(lying, 1))
  geometry.setAttribute('flicker', new BufferAttribute(flicker, 1))
  geometry.setIndex(index)
  const material = new ShaderMaterial({
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    uniforms: { uTime: clock.uTime },
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'glows'
  mesh.renderOrder = 5
  return mesh
}

// --- flames -------------------------------------------------------------------

const FLAME_VERTEX = /* glsl */ `
attribute vec2 corner;
attribute float size;
attribute float phase;
varying vec2 vUv;
varying float vPhase;
void main() {
  vUv = corner * 0.5 + 0.5;
  vPhase = phase;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xy += vec2(corner.x * 0.5, corner.y + 1.0) * size;
  gl_Position = projectionMatrix * mv;
}
`

const FLAME_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vPhase;
${NOISE}
void main() {
  float y = vUv.y;
  float n = fbm(vec2(vUv.x * 3.0 + vPhase, y * 2.4 - uTime * 2.6));
  float lick = fbm(vec2(vUv.x * 5.0 - vPhase, y * 4.0 - uTime * 4.1));
  float width = 0.46 * pow(1.0 - y, 0.75) * smoothstep(0.0, 0.12, y + 0.04);
  float dx = abs(vUv.x - 0.5 + (n - 0.5) * 0.35 * y);
  float body = (1.0 - smoothstep(width * 0.35, width, dx)) * (1.0 - smoothstep(0.25, 1.0, y + (lick - 0.5) * 0.6));
  vec3 col = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.62, 0.18), smoothstep(0.1, 0.5, body));
  col = mix(col, vec3(1.0, 0.95, 0.75), smoothstep(0.6, 0.95, body));
  gl_FragColor = vec4(col * body * 3.2, 1.0);
}
`

export function flames(list: readonly { at: Vector3; size: number; phase: number }[], clock: Clock): Mesh {
  const geometry = new BufferGeometry()
  const n = list.length
  const position = new Float32Array(n * 12)
  const corner = new Float32Array(n * 8)
  const size = new Float32Array(n * 4)
  const phase = new Float32Array(n * 4)
  const index: number[] = []
  const corners = [-1, -1, 1, -1, 1, 1, -1, 1]
  list.forEach((flame, i) => {
    for (let k = 0; k < 4; k++) {
      position.set([flame.at.x, flame.at.y, flame.at.z], (i * 4 + k) * 3)
      corner.set([corners[k * 2]!, corners[k * 2 + 1]!], (i * 4 + k) * 2)
      size[i * 4 + k] = flame.size
      phase[i * 4 + k] = flame.phase
    }
    const b = i * 4
    index.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('corner', new BufferAttribute(corner, 2))
  geometry.setAttribute('size', new BufferAttribute(size, 1))
  geometry.setAttribute('phase', new BufferAttribute(phase, 1))
  geometry.setIndex(index)
  const material = new ShaderMaterial({
    vertexShader: FLAME_VERTEX,
    fragmentShader: FLAME_FRAGMENT,
    uniforms: { uTime: clock.uTime },
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'flames'
  mesh.renderOrder = 6
  return mesh
}

// --- banners ------------------------------------------------------------------

export const BANNER = { width: 3.6, length: 11 }

export function bannerMaterial(clock: Clock, field: string, trim: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: field, roughness: 0.85, side: DoubleSide })
  const gold = { value: new Color(trim) }
  const size = { value: [BANNER.width, BANNER.length] }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: clock.uTime, uGold: gold, uBanner: size })
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
varying vec2 vBanner;
varying float vWave;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float hang = 1.0 - uv.y;
float phase = modelMatrix[3][0] * 0.37 + modelMatrix[3][2] * 0.11;
float wave = sin(uTime * 1.5 + position.y * 0.55 + phase) * 0.6 + sin(uTime * 2.6 + position.x * 1.4 + position.y * 0.9 + phase) * 0.3;
transformed.z += wave * 0.32 * hang;
transformed.x += sin(uTime * 0.8 + phase) * 0.14 * hang * hang;
vWave = wave * hang;
vBanner = uv;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uGold;
uniform vec2 uBanner;
varying vec2 vBanner;
varying float vWave;
${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 m = vec2((vBanner.x - 0.5) * uBanner.x, (vBanner.y - 1.0) * uBanner.y);
float notch = 1.6 - abs(m.x) * 0.9;
if (m.y < -uBanner.y + notch) discard;
float border = step(abs(m.x), uBanner.x * 0.5 - 0.22) * step(m.y, -0.3);
float band = step(abs(m.y + uBanner.y - notch - 0.55), 0.12);
vec2 q = m - vec2(0.0, -uBanner.y * 0.36);
float r = length(q);
float a = atan(q.y, q.x);
float burst = r - (0.78 + 0.42 * pow(abs(cos(a * 4.0)), 10.0) + 0.16 * pow(abs(cos(a * 4.0 + 0.785)), 10.0));
float emblem = 1.0 - smoothstep(0.0, 0.03, burst);
emblem *= 1.0 - (1.0 - smoothstep(0.0, 0.03, abs(r - 0.5) - 0.06));
vec3 field = diffuseColor.rgb * (0.82 + 0.3 * fbm(m * vec2(2.0, 0.6)));
vec3 colour = mix(uGold, field, border);
colour = mix(colour, uGold, band + emblem);
diffuseColor.rgb = colour * (0.82 + 0.28 * vWave);`,
      )
  }
  material.customProgramCacheKey = () => 'banner'
  return material
}

export function bannerGeometry(): PlaneGeometry {
  const geometry = new PlaneGeometry(BANNER.width, BANNER.length, 6, 24)
  geometry.translate(0, -BANNER.length / 2, 0)
  return geometry
}

// --- rising smoke -------------------------------------------------------------

const SMOKE_VERTEX = /* glsl */ `
attribute vec3 emitter;
attribute float seed;
uniform float uTime;
uniform float uScale;
varying float vAlpha;
void main() {
  float age = fract(uTime * 0.05 + seed);
  vec3 p = emitter + vec3(sin(age * 3.0 + seed * 6.0) * 0.6 + age * age * 9.0, age * 16.0, cos(age * 2.0 + seed * 5.0) * 0.5);
  vAlpha = smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.4);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (1.4 + age * 7.0) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

const SMOKE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.2, 1.0, r)) * vAlpha * 0.32;
  gl_FragColor = vec4(uColour, a);
}
`

export function smoke(chimneys: readonly Vector3[], colour: string, clock: Clock, lens: Lens, perChimney = 14): Points {
  const count = chimneys.length * perChimney
  const emitter = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  chimneys.forEach((at, c) => {
    for (let k = 0; k < perChimney; k++) {
      const i = c * perChimney + k
      emitter.set([at.x, at.y, at.z], i * 3)
      seed[i] = k / perChimney + c * 0.137
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(emitter.slice(), 3))
  geometry.setAttribute('emitter', new BufferAttribute(emitter, 3))
  geometry.setAttribute('seed', new BufferAttribute(seed, 1))
  const material = new ShaderMaterial({
    vertexShader: SMOKE_VERTEX,
    fragmentShader: SMOKE_FRAGMENT,
    uniforms: { uTime: clock.uTime, uScale: lens.uScale, uColour: { value: new Color(colour) } },
    blending: NormalBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.name = 'smoke'
  return points
}

// --- birds --------------------------------------------------------------------------

const BIRD_VERTEX = /* glsl */ `
attribute vec4 flight;
uniform float uTime;
uniform vec3 uCentre;
void main() {
  // each bird circles the towers on its own loop, height bobbing, wings beating
  float radius = flight.x;
  float speed = flight.y;
  float angle = flight.z + uTime * speed;
  vec3 centre = uCentre + vec3(sin(flight.z * 3.1) * 40.0, flight.w, cos(flight.z * 2.3) * 30.0);
  vec3 at = centre + vec3(cos(angle) * radius, sin(uTime * 0.4 + flight.z) * 3.0, sin(angle) * radius);
  vec3 ahead = normalize(vec3(-sin(angle), 0.0, cos(angle)) * sign(speed));
  vec3 side = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
  float beat = sin(uTime * 9.0 + flight.z * 17.0);
  vec3 p = at + side * position.x * 1.6 + vec3(0.0, abs(position.x) * beat * 0.9, 0.0) + ahead * position.z * 0.6;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`

const BIRD_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
void main() {
  gl_FragColor = vec4(uColour, 1.0);
}
`

/** A few birds wheeling over the city on clear days; flight is computed on the GPU. */
export function birds(centre: Vector3, colour: string, clock: Clock, count = 14, seed = 5): Mesh {
  const rng = random(seed)
  // one bird: body point in the middle, two wing tips that beat
  const shape = [-1, 0, 0.3, 0, 0, -0.4, 0, 0, 0.5, 1, 0, 0.3, 0, 0, 0.5, 0, 0, -0.4]
  const positions = new Float32Array(count * shape.length)
  const flight = new Float32Array(count * 6 * 4)
  for (let b = 0; b < count; b++) {
    positions.set(shape, b * shape.length)
    const loop = [20 + rng() * 45, (rng() < 0.5 ? -1 : 1) * (0.12 + rng() * 0.1), rng() * Math.PI * 2, rng() * 40]
    for (let v = 0; v < 6; v++) flight.set(loop, (b * 6 + v) * 4)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('flight', new BufferAttribute(flight, 4))
  const material = new ShaderMaterial({
    vertexShader: BIRD_VERTEX,
    fragmentShader: BIRD_FRAGMENT,
    uniforms: { uTime: clock.uTime, uCentre: { value: centre }, uColour: { value: new Color(colour) } },
    side: DoubleSide,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'birds'
  return mesh
}
