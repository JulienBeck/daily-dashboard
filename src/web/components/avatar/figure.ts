import type { Color, Material, Mesh, MeshStandardMaterial, Object3D, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { tint } from './wardrobe.js'
import { NOISE } from './world/glsl.js'

// Readies the figure from the GLB for the character screen: one shared skeleton
// for all its parts, and materials that look painted rather than photographed.
// The heroic build itself (proportions, oversized armour) comes from Blender.

// ---------------------------------------------------------------------------
// Skeleton

/**
 * The loader gives every skinned part its own copy of the one skeleton, and each
 * copy uploads its bone texture every frame: some 25 uploads that stall the GPU
 * (on Apple's Metal they halve the frame rate). Parts with the same bones and
 * bind pose share one skeleton instead. Returns the skeletons left in use.
 */
export function shareSkeleton(root: Object3D): Skeleton[] {
  const kept: Skeleton[] = []
  const same = (a: Skeleton, b: Skeleton) =>
    a.bones.length === b.bones.length &&
    a.bones.every((bone, i) => bone === b.bones[i] && a.boneInverses[i]!.equals(b.boneInverses[i]!))
  root.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const match = kept.find((skeleton) => same(skeleton, mesh.skeleton))
    if (match) mesh.skeleton = match
    else kept.push(mesh.skeleton)
  })
  return kept
}

// ---------------------------------------------------------------------------
// Painted materials

export interface Hero {
  uHeroKeyDir: { value: Vector3 }
  uHeroKeyColour: { value: Color }
  uHeroRimDir: { value: Vector3 }
  uHeroRimColour: { value: Color }
}

type Kind = 'skin' | 'hair' | 'eye' | 'cloth' | 'leather' | 'metal' | 'wood'
const KIND: Record<Kind, number> = { skin: 0, hair: 1, eye: 2, cloth: 3, leather: 4, metal: 5, wood: 6 }

function kindOf(material: MeshStandardMaterial): Kind {
  const name = material.name
  if (name === 'Human.body') return 'skin'
  if (name === 'Human.low-poly') return 'eye'
  if (name.startsWith('Human.')) return 'hair'
  if (material.metalness >= 0.5) return 'metal'
  const surface = material.normalMap?.name
  if (surface === 'cloth') return 'cloth'
  if (surface === 'wood') return 'wood'
  return 'leather'
}

const VERTEX_HEAD = /* glsl */ `
varying vec3 vRest;
`

const FRAGMENT_HEAD = /* glsl */ `
uniform vec3 uHeroKeyDir;
uniform vec3 uHeroKeyColour;
uniform vec3 uHeroRimDir;
uniform vec3 uHeroRimColour;
varying vec3 vRest;
${NOISE}
vec3 heroSaturate(vec3 c, float amount) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), c, amount), 0.0);
}
`

// Hand-painted texture look: per-material mottling in the bind pose, so it sticks
// to the body while it moves, richer colour, and light baked in from above.
const SURFACE = /* glsl */ `
{
  vec3 p = vRest;
  float tone = 1.0;
  float richness = 1.25;
#if HERO_KIND == 0
  richness = 1.12;
#elif HERO_KIND == 3
  tone = 0.84 + 0.2 * vnoise3(p * 9.0) + 0.1 * vnoise3(p * 34.0);
#elif HERO_KIND == 4
  tone = 0.74 + 0.36 * vnoise3(p * 13.0) + 0.14 * vnoise3(p * 52.0);
#elif HERO_KIND == 5
  tone = 0.9 + 0.16 * vnoise3(p * vec3(7.0, 46.0, 7.0));
  richness = 1.1;
#elif HERO_KIND == 6
  tone = 0.74 + 0.34 * vnoise3(p * vec3(70.0, 5.0, 70.0)) + 0.1 * vnoise3(p * 20.0);
#endif
  float lift = mix(0.74, 1.1, smoothstep(0.05, 1.9, p.y));
  diffuseColor.rgb = heroSaturate(diffuseColor.rgb, richness) * tone * lift;
}
`

// Character-screen lighting inside the figure's shader, so it never touches the
// city: a warm wrapped key, painted reflections on metal, warmth under the skin,
// a cool rim along the silhouette and darker edges for volume.
const LIGHT = /* glsl */ `
{
  vec3 heroN = normalize(normal);
  vec3 heroG = normalize(nonPerturbedNormal);
  vec3 heroV = normalize(vViewPosition);
  float heroLambert = dot(heroN, uHeroKeyDir);
  float heroWrap = max((heroLambert + 0.5) / 1.5, 0.0);
  vec3 heroKey = uHeroKeyColour * mix(max(heroLambert, 0.0), heroWrap, 0.35);
#if HERO_KIND == 5
  vec3 heroR = reflect(-heroV, heroN);
  float heroSky = smoothstep(-0.1, 0.5, heroR.y);
  float heroHorizon = exp(-abs(heroR.y + 0.05) * 14.0);
  vec3 heroEnv = mix(vec3(0.03), vec3(0.6), heroSky) + vec3(0.3, 0.26, 0.22) * heroHorizon;
  outgoingLight = outgoingLight * 0.6 + diffuseColor.rgb * heroEnv * (0.3 + 0.4 * uHeroKeyColour);
  outgoingLight += uHeroKeyColour * pow(max(dot(heroR, uHeroKeyDir), 0.0), 40.0) * 1.2;
  outgoingLight += diffuseColor.rgb * heroKey * 0.25;
#elif HERO_KIND == 2
  // deep in their sockets the eyes would go dark; painted eyes catch the light
  outgoingLight += diffuseColor.rgb * (heroWrap * uHeroKeyColour * 0.6 + 0.12);
#else
  outgoingLight += diffuseColor.rgb * heroKey;
#endif
#if HERO_KIND == 0
  float heroScatter = smoothstep(-0.45, 0.2, heroLambert) * (1.0 - smoothstep(0.2, 0.8, heroLambert));
  outgoingLight += diffuseColor.rgb * vec3(0.55, 0.18, 0.1) * heroScatter * 0.7;
#endif
  float heroFacing = clamp(dot(heroG, heroV), 0.0, 1.0);
  float heroFresnel = pow(1.0 - heroFacing, 3.5);
  float heroSide = smoothstep(0.0, 0.7, dot(heroG, uHeroRimDir));
  outgoingLight += uHeroRimColour * heroFresnel * heroSide;
  outgoingLight *= mix(0.7, 1.0, smoothstep(0.0, 0.5, heroFacing + max(heroLambert, 0.0) * 0.4));
}
`

export function dress(root: Object3D, hero: Hero) {
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh) return
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const own = (material: Material) => {
      const copy = material.clone() as MeshStandardMaterial
      const colour = tint(copy.name)
      if (colour && copy.color) copy.color.set(colour)
      const kind = kindOf(copy)
      copy.defines = { ...copy.defines, HERO_KIND: KIND[kind] }
      copy.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, hero)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
        let fragment = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n${SURFACE}`)
          // less fill from the sky, so the key light models the figure
          .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 0.6;')
          .replace('#include <opaque_fragment>', `${LIGHT}\n#include <opaque_fragment>`)
        // skin: the build paints its strokes into the texture; read it a little soft,
        // so they stay strokes instead of turning into texels
        if (kind === 'skin') fragment = fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, 0.5 )')
        shader.fragmentShader = fragment
      }
      copy.customProgramCacheKey = () => `hero-${kind}`
      return copy
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material)
  })
}
