import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three'
import { random } from '../../../seasonDecor.js'
import type { Weather } from './palette.js'
import type { Clock, Lens } from './props.js'

// Everything that drifts through the air: one point cloud per depth band, each
// particle moved entirely on the GPU from its seed, so nothing is updated per frame.

interface Volume {
  min: Vector3
  size: Vector3
  count: number
  sizes: [number, number]
}

interface Behaviour {
  fall: number
  sway: number
  wind: number
  alpha: number
  additive: boolean
}

const BEHAVIOUR: Record<Weather, Behaviour> = {
  snow: { fall: 0.9, sway: 0.45, wind: 0.35, alpha: 0.95, additive: false },
  petals: { fall: 0.45, sway: 1.1, wind: 0.8, alpha: 0.95, additive: false },
  leaves: { fall: 0.8, sway: 1.3, wind: 0.9, alpha: 1, additive: false },
  motes: { fall: -0.05, sway: 0.5, wind: 0.15, alpha: 0.8, additive: true },
}

const KIND: Record<Weather, number> = { snow: 0, petals: 1, leaves: 2, motes: 3 }

const VERTEX = /* glsl */ `
attribute vec3 seed;
uniform float uTime;
uniform float uScale;
uniform vec3 uMin;
uniform vec3 uSize;
uniform vec2 uSizes;
uniform float uFall;
uniform float uSway;
uniform float uWind;
varying float vAlpha;
varying float vSpin;
varying float vFlip;
varying float vTone;
void main() {
  vec3 p = uMin + seed * uSize;
  float speed = uFall * (0.6 + 0.8 * fract(seed.x * 7.13));
  float phase = seed.z * 40.0;
  p.y = uMin.y + mod(p.y - uMin.y - uTime * speed, uSize.y);
  p.x = uMin.x + mod(p.x - uMin.x + sin(uTime * 0.6 + phase) * uSway + uTime * uWind, uSize.x);
  p.z += cos(uTime * 0.47 + phase) * uSway * 0.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float size = mix(uSizes.x, uSizes.y, fract(seed.y * 13.7));
  gl_PointSize = clamp(size * uScale / -mv.z, 1.2, 64.0);
  float depth = -mv.z;
  vAlpha = smoothstep(2.5, 5.0, depth) * mix(0.45, 1.0, smoothstep(4.0, 10.0, depth));
  vSpin = uTime * (0.8 + seed.x * 2.2) + phase;
  vFlip = cos(uTime * (1.1 + seed.y * 1.7) + phase);
  vTone = fract(seed.z * 91.7);
  gl_Position = projectionMatrix * mv;
}
`

const FRAGMENT = /* glsl */ `
uniform float uAlpha;
varying float vAlpha;
varying float vSpin;
varying float vFlip;
varying float vTone;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
#if KIND == 0
  float r = length(c);
  float a = (1.0 - smoothstep(0.25, 1.0, r));
  vec3 col = mix(vec3(0.86, 0.9, 1.0), vec3(1.0), (1.0 - smoothstep(0.0, 0.8, r)));
#elif KIND == 1 || KIND == 2
  float s = sin(vSpin);
  float k = cos(vSpin);
  vec2 q = mat2(k, -s, s, k) * c;
  q.x /= max(0.25, abs(vFlip));
#if KIND == 1
  float d = length(q * vec2(1.0, 1.9));
  float a = (1.0 - smoothstep(0.75, 0.95, d));
  vec3 col = mix(vec3(1.0, 0.78, 0.86), vec3(1.0, 0.95, 0.97), (1.0 - smoothstep(0.0, 0.7, d))) * (0.9 + 0.1 * vFlip);
#else
  float d = length(q * vec2(1.7, 1.0));
  float a = (1.0 - smoothstep(0.8, 0.95, d)) * (1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.06, abs(q.x))) * step(abs(q.y), 0.8));
  vec3 col = mix(vec3(0.85, 0.3, 0.08), vec3(0.95, 0.62, 0.12), vTone);
  col = mix(col, vec3(0.55, 0.16, 0.08), step(0.8, vTone)) * (0.75 + 0.25 * vFlip);
#endif
#else
  float r = length(c);
  float a = pow(max(0.0, 1.0 - r), 2.0);
  vec3 col = vec3(1.0, 0.82, 0.45) * 2.0;
#endif
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a * vAlpha * uAlpha);
}
`

const VOLUMES: Record<Weather, Volume[]> = {
  snow: [
    { min: new Vector3(-12, -2, -36), size: new Vector3(46, 18, 42), count: 2600, sizes: [0.026, 0.045] },
    { min: new Vector3(-30, -2, -190), size: new Vector3(130, 40, 154), count: 4200, sizes: [0.14, 0.24] },
  ],
  petals: [
    { min: new Vector3(-12, -2, -36), size: new Vector3(46, 18, 42), count: 1100, sizes: [0.07, 0.11] },
    { min: new Vector3(-30, -2, -190), size: new Vector3(130, 40, 154), count: 1700, sizes: [0.26, 0.38] },
  ],
  leaves: [
    { min: new Vector3(-12, -2, -36), size: new Vector3(46, 18, 42), count: 300, sizes: [0.08, 0.12] },
    { min: new Vector3(-30, -2, -190), size: new Vector3(130, 40, 154), count: 500, sizes: [0.26, 0.38] },
  ],
  motes: [{ min: new Vector3(-10, -1, -30), size: new Vector3(40, 10, 36), count: 500, sizes: [0.02, 0.035] }],
}

export function weather(kind: Weather, clock: Clock, lens: Lens, seed = 4242): Points[] {
  const rng = random(seed)
  const behaviour = BEHAVIOUR[kind]
  return VOLUMES[kind].map((volume, index) => {
    const seeds = new Float32Array(volume.count * 3)
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(volume.count * 3), 3))
    geometry.setAttribute('seed', new BufferAttribute(seeds, 3))
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      defines: { KIND: KIND[kind] },
      uniforms: {
        uTime: clock.uTime,
        uScale: lens.uScale,
        uMin: { value: volume.min },
        uSize: { value: volume.size },
        uSizes: { value: volume.sizes },
        uFall: { value: behaviour.fall },
        uSway: { value: behaviour.sway },
        uWind: { value: behaviour.wind },
        uAlpha: { value: behaviour.alpha },
      },
      transparent: true,
      depthWrite: false,
      blending: behaviour.additive ? AdditiveBlending : NormalBlending,
      fog: false,
    })
    const points = new Points(geometry, material)
    points.frustumCulled = false
    points.name = `weather-${kind}-${index}`
    points.renderOrder = 8
    return points
  })
}
