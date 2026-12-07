import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { NOISE } from './glsl.js'
import type { Look } from './palette.js'

// A painted sky on the inside of a sphere: gradient, sun glow with slow light
// shafts, two drifting cloud layers and, at dusk, a few twinkling stars. The
// clouds are mapped by azimuth and elevation like a painted panorama, so they
// keep their shape in the narrow band the camera actually sees.

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform vec3 uSunColour;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCover;
uniform float uSpeed;
uniform float uStars;
uniform float uDisc;
uniform float uTime;
uniform float uClouds;
varying vec3 vDir;
${NOISE}

float layer(vec2 p, float cover) {
  float n = fbm(p);
  return smoothstep(1.0 - cover, 1.0 - cover + 0.1, n);
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uMiddle, smoothstep(0.0, 0.07, h));
  col = mix(col, uZenith, smoothstep(0.05, 0.3, h));
  col = mix(col, uHorizon * 0.85, (1.0 - smoothstep(-0.08, 0.0, h)));

  vec3 sun = normalize(uSunDir);
  float s = max(dot(d, sun), 0.0);
  float az = atan(d.x, -d.z);
  float sunAz = atan(sun.x, -sun.z);
  vec2 rel = vec2((az - sunAz) * 1.4, h - sun.y);
  float angle = atan(rel.y, rel.x);
  float shafts = fbm3(vec2(angle * 5.0, uTime * 0.03)) ;
  shafts = smoothstep(0.45, 0.85, shafts) * (1.0 - smoothstep(0.05, 0.9, length(rel))) * step(-0.02, h);
  float hug = exp(-max(h, 0.0) * 14.0);
  col += uGlow * (pow(s, 6.0) * 0.55 * hug + pow(s, 90.0) * 0.8 + shafts * 0.25 * pow(s, 4.0));
  col += uSunColour * smoothstep(0.9993, 0.9997, s) * 6.0 * uDisc;

  vec2 grid = vec2(az, h) * 260.0;
  float cell = hash12(floor(grid));
  vec2 spot = fract(grid) - 0.5 - (vec2(hash12(floor(grid) + 3.7), hash12(floor(grid) + 9.1)) - 0.5) * 0.5;
  float star = step(0.9965, cell) * (1.0 - smoothstep(0.03, 0.16, length(spot))) * smoothstep(0.06, 0.3, h) * uStars;
  star *= 0.6 + 0.4 * sin(uTime * (2.0 + cell * 3.0) + cell * 80.0);

  // the camera sees only a narrow band above the horizon, so elevation is
  // stretched: clouds pile up near the horizon and thin out above
  vec2 p = vec2(az * 3.0 + uTime * uSpeed, pow(max(h, 0.0), 0.7) * 11.0);
  vec2 drift = vec2(uTime * uSpeed * 0.7, 0.0);
  float high = layer(p * vec2(0.55, 1.1) + vec2(13.0, 0.0), uCover * 0.75);
  float low = layer(p * vec2(0.9, 1.5) + drift, uCover);
  float topHigh = fbm(p * vec2(0.55, 1.1) + vec2(13.0, 0.09));
  float topLow = fbm(p * vec2(0.9, 1.5) + drift + vec2(0.0, 0.11));
  float shadeHigh = clamp(0.55 + (topHigh - fbm(p * vec2(0.55, 1.1) + vec2(13.0, 0.0))) * 5.0, 0.0, 1.0);
  float shadeLow = clamp(0.6 + (topLow - fbm(p * vec2(0.9, 1.5) + drift)) * 5.0, 0.0, 1.0);
  float near = pow(s, 4.0);
  vec3 cloudHigh = mix(uCloudShade, uCloudLit, shadeHigh) + uGlow * near * 0.6;
  vec3 cloudLow = mix(uCloudShade, uCloudLit, shadeLow * 0.85) + uGlow * near * 0.45;
  float fade = smoothstep(-0.01, 0.05, h) * uClouds;
  col = mix(col, cloudHigh, high * fade * 0.7);
  col = mix(col, cloudLow, low * fade * 0.95);
  col += vec3(star) * (1.0 - max(high, low));

  gl_FragColor = vec4(col, 1.0);
}
`

export interface Sky {
  mesh: Mesh
  update(seconds: number): void
  dispose(): void
}

export function createSky(look: Look, clouds = 1): Sky {
  const colour = (hex: string) => new Color(hex)
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: colour(look.sky.zenith) },
      uMiddle: { value: colour(look.sky.middle) },
      uHorizon: { value: colour(look.sky.horizon) },
      uGlow: { value: colour(look.sky.glow) },
      uSunDir: { value: new Vector3(...look.sun.direction).normalize() },
      uSunColour: { value: colour(look.sun.colour) },
      uCloudLit: { value: colour(look.clouds.lit) },
      uCloudShade: { value: colour(look.clouds.shade) },
      uCover: { value: look.clouds.cover },
      uSpeed: { value: look.clouds.speed },
      uStars: { value: look.stars },
      uDisc: { value: look.sun.disc },
      uTime: { value: 0 },
      uClouds: { value: clouds },
    },
  })
  const mesh = new Mesh(new SphereGeometry(2600, 48, 32), material)
  mesh.name = 'sky'
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  return {
    mesh,
    update(seconds) {
      material.uniforms.uTime!.value = seconds
    },
    dispose() {
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
