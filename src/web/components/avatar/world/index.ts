import {
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PMREMGenerator,
  PointLight,
  Scene,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { SeasonKey } from '../../../../shared/types.js'
import { architecture } from './architecture.js'
import { GATE } from './layout.js'
import { forest, grove, ground, mountains } from './landscape.js'
import { lookFor } from './palette.js'
import { Kit, paintMaterial, shared } from './paint.js'
import { bannerGeometry, bannerMaterial, birds, type Clock, flames, type Glow, glows, type Lens, smoke } from './props.js'
import { createSky } from './sky.js'
import { weather } from './weather.js'

export interface World {
  /** Moon or sun; also casts the figure's shadow onto the dais. */
  key: DirectionalLight
  update(seconds: number): void
  resize(heightPx: number, fov: number): void
  dispose(): void
}

function release(root: Object3D) {
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.geometry) return
    mesh.geometry.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials as Material[]) material.dispose()
  })
}

export function createWorld(renderer: WebGLRenderer, scene: Scene, season: SeasonKey): World {
  const look = lookFor(season)
  const clock: Clock = { uTime: { value: 0 } }
  const lens: Lens = { uScale: { value: 600 } }
  const uniforms = shared(look.snow)
  const root = new Group()
  root.name = 'world'

  const night = look.lamp.intensity
  const materials = {
    wall: paintMaterial({ pattern: 'ashlar', colour: '#bdb6aa', accent: '#4f4a46', size: [1.5, 0.66] }, uniforms),
    trim: paintMaterial({ pattern: 'ashlar', colour: '#8f8a84', accent: '#3a3633', size: [1.0, 0.48] }, uniforms),
    parapet: paintMaterial({ pattern: 'ashlar', colour: '#aaa49b', accent: '#4a4642', size: [2.8, 0.6] }, uniforms),
    floor: paintMaterial({ pattern: 'flags', colour: '#a29d96', accent: '#45403c', size: [1.35, 0.95] }, uniforms),
    dais: paintMaterial({ pattern: 'flags', colour: '#8a8490', accent: '#3a3640', size: [0.95, 0.95], snowy: false, roughness: 0.55 }, uniforms),
    roof: paintMaterial({ pattern: 'shingles', colour: '#4f8e84', accent: '#1d3330', size: [0.6, 0.42] }, uniforms),
    roofHouse: paintMaterial({ pattern: 'shingles', colour: '#ffffff', accent: '#2a2220', size: [0.5, 0.36] }, uniforms),
    plaster: paintMaterial({ pattern: 'timber', colour: '#ffffff', accent: '#4a3322' }, uniforms),
    iron: paintMaterial({ pattern: 'metal', colour: '#34302f', roughness: 0.5, metalness: 0.6 }, uniforms),
    gold: paintMaterial({ pattern: 'metal', colour: '#d6a645', roughness: 0.32, metalness: 0.9, snowy: false }, uniforms),
    enamel: paintMaterial({ pattern: 'plain', colour: '#7d1a22', snowy: false, roughness: 0.4 }, uniforms),
    ground: paintMaterial({ pattern: 'ground', colour: look.grass }, uniforms),
    glass: new MeshBasicMaterial({ color: new Color(look.lamp.colour).multiplyScalar(1 + 1.7 * night) }),
    window: new MeshBasicMaterial({ vertexColors: true, color: new Color(1, 1, 1).multiplyScalar(0.3 + 0.7 * night) }),
    dark: new MeshBasicMaterial({ color: '#17121a' }),
    rune: new MeshBasicMaterial({ color: new Color('#8fdcff').multiplyScalar(0.6), transparent: true, opacity: 0.3 }),
  }

  const kit = new Kit()
  const fixtures = architecture(kit)
  ground(kit)
  const built = kit.build(materials, 'city')
  root.add(built)

  const foliage = paintMaterial({ pattern: 'plain', colour: '#ffffff' }, uniforms)
  root.add(forest(foliage, look))
  root.add(mountains(look))
  const trees = grove(look, uniforms)
  if (trees) root.add(trees)

  const sky = createSky(look)
  root.add(sky.mesh)

  const lampColour = new Color(look.lamp.colour)
  const glowList: Glow[] = []
  fixtures.lamps.forEach((at, i) => {
    const near = i < 2
    glowList.push({ at, size: near ? 1.3 : 1.6, colour: lampColour.clone().multiplyScalar(0.35 + 0.9 * night), phase: i * 1.7 })
    glowList.push({
      at: new Vector3(at.x, at.y - (near ? 4.35 : 3.75), at.z),
      size: near ? 4.5 : 3.6,
      colour: lampColour.clone().multiplyScalar(0.28 * night),
      phase: i * 1.7,
      flat: true,
      flicker: 0.5,
    })
  })
  for (const [i, at] of fixtures.braziers.entries()) {
    glowList.push({ at: at.clone().setY(at.y + 1), size: 3.2, colour: new Color('#ff8a3a').multiplyScalar(0.45), phase: i * 3.1 })
  }
  root.add(glows(glowList, clock))
  root.add(flames(fixtures.braziers.map((at, i) => ({ at, size: 2.2, phase: i * 2.3 })), clock))

  const bannerMat = bannerMaterial(clock, '#7d1a22', '#e0b050')
  const bannerGeo = bannerGeometry()
  for (const banner of fixtures.banners) {
    const mesh = new Mesh(bannerGeo, bannerMat)
    mesh.position.copy(banner.at)
    mesh.rotation.y = banner.rotation
    mesh.name = 'banner'
    root.add(mesh)
  }

  root.add(smoke(fixtures.chimneys, season === 'winter' ? '#c9c6d6' : '#d8d2c8', clock, lens))
  for (const points of weather(look.weather, clock, lens)) root.add(points)
  if (look.birds) root.add(birds(new Vector3(GATE.x, GATE.level + 55, GATE.wall - 60), '#2b2a33', clock))

  // lighting: the lanterns next to the dais warm the figure from behind, the
  // key light models it from the front, the sky rims it
  scene.fog = new FogExp2(look.fog.colour, look.fog.density)
  const hemisphere = new HemisphereLight(look.hemisphere.sky, look.hemisphere.ground, look.hemisphere.intensity)
  const key = new DirectionalLight(look.light.colour, look.light.intensity)
  key.position.set(-3, 7, 6.5)
  key.target.position.set(0, 0.9, 0)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -2.5
  key.shadow.camera.right = 2.5
  key.shadow.camera.top = 3
  key.shadow.camera.bottom = -2
  key.shadow.camera.near = 2
  key.shadow.camera.far = 20
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.02
  key.shadow.radius = 4
  root.add(hemisphere, key, key.target)
  for (const at of fixtures.lamps.slice(0, 2)) {
    const light = new PointLight(look.lamp.colour, 12 * (0.15 + night), 14, 1.7)
    light.position.copy(at)
    root.add(light)
  }

  // environment for reflections and ambient light: the same sky without clouds
  const pmrem = new PMREMGenerator(renderer)
  const envScene = new Scene()
  const envSky = createSky(look, 0)
  envSky.mesh.scale.setScalar(0.02)
  envScene.add(envSky.mesh)
  const environment: Texture = pmrem.fromScene(envScene, 0.02, 0.1, 100).texture
  envSky.dispose()
  pmrem.dispose()
  scene.environment = environment
  scene.environmentIntensity = 0.35

  scene.add(root)

  return {
    key,
    update(seconds) {
      clock.uTime.value = seconds
      uniforms.uTime.value = seconds
      sky.update(seconds)
    },
    resize(heightPx, fov) {
      lens.uScale.value = heightPx / 2 / Math.tan((fov * Math.PI) / 360)
    },
    dispose() {
      scene.remove(root)
      release(root)
      foliage.dispose()
      environment.dispose()
      scene.environment = null
      scene.fog = null
    },
  }
}
