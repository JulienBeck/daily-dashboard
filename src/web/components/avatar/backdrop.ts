import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RepeatWrapping,
  type Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three'
import { random } from '../../seasonDecor.js'

export interface Backdrop {
  root: Object3D
  ready: Promise<void>
  update(seconds: number): void
  fit(aspect: number): void
  dispose(): void
}

export interface Layer {
  name: string
  file: string
  distance: number
  rect: [number, number, number, number]
}

export interface Manifest {
  unit: number
  layers: Layer[]
}

export interface Sources {
  manifest(url: string): Promise<Manifest>
  texture(url: string): Promise<Texture>
}

interface Motion {
  sway: number
  bob: number
  tilt: number
  speed: number
}

export const EYE = { y: 0.9, z: 5.6 }
export const PICTURE = 'picture.webp'
const UNIT = 100
const SUN = { u: 6.65, v: 8.2 }
const SHADOW = { u: -0.35, v: -0.3 }

const MOTION: Record<string, Motion> = {
  banks: { sway: 0.3, bob: 0, tilt: 0, speed: 0.022 },
  'front-waves': { sway: 0.7, bob: 0.22, tilt: 0.006, speed: 0.07 },
  'back-waves': { sway: 0.55, bob: 0.18, tilt: 0.005, speed: 0.055 },
  bridge: { sway: 0.18, bob: 0, tilt: 0, speed: 0.02 },
  city: { sway: 0.12, bob: 0, tilt: 0, speed: 0.017 },
  castle: { sway: 0.08, bob: 0, tilt: 0, speed: 0.014 },
  hills: { sway: 0.05, bob: 0, tilt: 0, speed: 0.012 },
  clouds: { sway: 2.5, bob: 0, tilt: 0, speed: 0.005 },
}
const GENTLE: Motion = { sway: 0.1, bob: 0, tilt: 0, speed: 0.02 }

export function place(u: number, v: number, distance: number, unit = UNIT) {
  const scale = distance / unit
  return { x: u * scale, y: EYE.y + v * scale, z: EYE.z - distance, scale }
}

export function placement(layer: Layer, unit: number) {
  const [left, right, bottom, top] = layer.rect
  const centre = place((left + right) / 2, (bottom + top) / 2, layer.distance, unit)
  return { ...centre, width: (right - left) * centre.scale, height: (top - bottom) * centre.scale }
}

export function motion(name: string, seconds: number, phase: number) {
  const { sway, bob, tilt, speed } = MOTION[name] ?? GENTLE
  const angle = seconds * speed * Math.PI * 2 + phase
  return { u: sway * Math.sin(angle), v: bob * Math.sin(angle * 1.7 + 1), roll: tilt * Math.sin(angle * 0.8) }
}

export function drift(start: number, speed: number, seconds: number, span: number): number {
  return ((((start + speed * seconds + span / 2) % span) + span) % span) - span / 2
}

export function cover(texture: Texture, aspect: number) {
  const { width, height } = texture.image as { width: number; height: number }
  const ratio = width / height
  const x = Math.min(1, aspect / ratio)
  const y = Math.min(1, ratio / aspect)
  texture.repeat.set(x, y)
  texture.offset.set((1 - x) / 2, (1 - y) / 2)
}

function release(object: Object3D) {
  object.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.geometry) return
    mesh.geometry.dispose()
    const material = mesh.material as Material & { map?: Texture | null }
    material.map?.dispose()
    material.dispose()
  })
}

function alpha(width: number, height: number, shape: (u: number, v: number) => number): DataTexture {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = shape((x + 0.5) / width, (y + 0.5) / height)
      data.set([255, 255, 255, Math.round(Math.max(0, Math.min(1, value)) * 255)], (y * width + x) * 4)
    }
  }
  const texture = new DataTexture(data, width, height)
  texture.needsUpdate = true
  return texture
}

const glow = () => alpha(64, 64, (u, v) => Math.max(0, 1 - Math.hypot(u * 2 - 1, v * 2 - 1)) ** 2)

function sky(): Mesh {
  const { x, y, z, scale } = place(0, 2.5, 450)
  const geometry = new PlaneGeometry(90 * scale, 50 * scale, 1, 40)
  const stops: [number, Color][] = [
    [-25, new Color('#ffd79a')],
    [-4, new Color('#ffcf8a')],
    [6, new Color('#f6b47f')],
    [14, new Color('#c99a94')],
    [22, new Color('#6f88aa')],
    [30, new Color('#46658c')],
  ]
  const position = geometry.getAttribute('position')
  const colours = new Float32Array(position.count * 3)
  const colour = new Color()
  for (let i = 0; i < position.count; i++) {
    const v = position.getY(i) / scale + 2.5
    const upper = stops.findIndex(([height]) => height >= v)
    if (upper === 0) colour.copy(stops[0]![1])
    else if (upper < 0) colour.copy(stops[stops.length - 1]![1])
    else {
      const [from, low] = stops[upper - 1]!
      const [to, high] = stops[upper]!
      colour.lerpColors(low, high, (v - from) / (to - from))
    }
    colours.set([colour.r, colour.g, colour.b], i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3))
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, depthWrite: false, toneMapped: false }))
  mesh.position.set(x, y, z)
  mesh.name = 'sky'
  return mesh
}

function sun(): Group {
  const { x, y, z, scale } = place(SUN.u, SUN.v, 440)
  const group = new Group()
  group.name = 'sun'
  group.position.set(x, y, z)
  const halo = new Mesh(
    new PlaneGeometry(14 * scale, 14 * scale),
    new MeshBasicMaterial({ color: '#ffd28a', map: glow(), transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  )
  halo.position.z = -1
  group.add(halo, new Mesh(new CircleGeometry(0.7 * scale, 48), new MeshBasicMaterial({ color: '#fff4d6', toneMapped: false })))
  return group
}

interface Ray {
  mesh: Mesh
  angle: number
  phase: number
}

function rays(rng: () => number): { group: Group; rays: Ray[] } {
  const { x, y, z, scale } = place(SUN.u, SUN.v, 300)
  const group = new Group()
  group.name = 'rays'
  group.position.set(x, y, z)
  const texture = alpha(32, 64, (u, v) => Math.sin(Math.PI * u) ** 2 * Math.min(1, v * 6) * (1 - v) ** 1.4)
  const list = Array.from({ length: 11 }, (_, i) => {
    const length = (26 + rng() * 22) * scale
    const width = (6 + rng() * 5) * scale
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, width / 2, length, 0, -width / 2, length, 0]), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0.5, 0, 1, 1, 0, 1]), 2))
    const mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: '#fff0c8', map: texture, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    )
    mesh.name = 'ray'
    const angle = (i / 11) * Math.PI * 2 + rng() * 0.3
    mesh.rotation.z = angle
    group.add(mesh)
    return { mesh, angle, phase: rng() * Math.PI * 2 }
  })
  return { group, rays: list }
}

interface Bird {
  object: Group
  start: number
  phase: number
}

function birds(rng: () => number): Bird[] {
  const wing = new BufferGeometry()
  wing.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1.6, 0.15, 0, 0.2, 0.35, 0]), 3))
  const ink = new MeshBasicMaterial({ color: '#6b4334', toneMapped: false })
  return Array.from({ length: 5 }, (_, i) => {
    const bird = new Group()
    bird.name = 'bird'
    const left = new Mesh(wing, ink)
    left.scale.x = -1
    bird.add(left, new Mesh(wing, ink))
    const { y, z } = place(0, 13 + rng() * 3 + i * 0.4, 200)
    bird.position.set(0, y, z + i)
    return { object: bird, start: -i * 4 - rng() * 3, phase: rng() * Math.PI * 2 }
  })
}

function cobbles(): DataTexture {
  const size = 128
  const stones = 8
  const data = new Uint8Array(size * size * 4)
  const rng = random(5)
  const shades = Array.from({ length: stones * stones }, () => 0.8 + rng() * 0.2)
  const cell = size / stones
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / cell)
    for (let x = 0; x < size; x++) {
      const shifted = (x + (row % 2) * (cell / 2)) % size
      const column = Math.floor(shifted / cell)
      const edge = Math.min(shifted % cell, cell - (shifted % cell), y % cell, cell - (y % cell))
      const light = edge < 1.5 ? 0.6 : shades[row * stones + column]! * Math.min(1, 0.8 + edge / cell)
      data.set([Math.round(light * 255), Math.round(light * 240), Math.round(light * 220), 255], (y * size + x) * 4)
    }
  }
  const texture = new DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(20, 5)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function terrace(): Group {
  const group = new Group()
  group.name = 'terrace'
  const floor = new Mesh(new BoxGeometry(24, 0.5, 6), new MeshStandardMaterial({ color: '#a07e5e', map: cobbles(), roughness: 0.95 }))
  floor.position.set(0, -0.25, 0.4)
  const ledge = new Mesh(new BoxGeometry(24, 0.16, 0.5), new MeshStandardMaterial({ color: '#7a5c44', roughness: 0.95 }))
  ledge.position.set(0, 0.08, -2.4)
  group.add(floor, ledge)
  return group
}

const browser: Sources = {
  async manifest(url) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: ${response.status}`)
    return (await response.json()) as Manifest
  },
  texture: (url) => new TextureLoader().loadAsync(url),
}

interface Sheet {
  mesh: Mesh
  name: string
  home: { x: number; y: number; scale: number }
  phase: number
}

export function createBackdrop(scene: Scene, base: string, sources: Sources = browser): Backdrop {
  const rng = random(1931)
  const root = new Group()
  root.name = 'backdrop'
  const fan = rays(rng)
  let beams = fan.rays
  let flock = birds(rng)
  root.add(sky(), sun(), fan.group, terrace(), ...flock.map((bird) => bird.object))
  scene.add(root)

  const sheets: Sheet[] = []
  let clock = 0
  let aspect = 1
  let picture: Texture | null = null
  let gone = false

  const update = (seconds: number) => {
    clock = seconds
    for (const sheet of sheets) {
      const offset = motion(sheet.name, seconds, sheet.phase)
      sheet.mesh.position.x = sheet.home.x + offset.u * sheet.home.scale
      sheet.mesh.position.y = sheet.home.y + offset.v * sheet.home.scale
      sheet.mesh.rotation.z = offset.roll
    }
    for (const ray of beams) {
      ray.mesh.rotation.z = ray.angle + 0.03 * Math.sin(seconds * 0.15 + ray.phase)
      ;(ray.mesh.material as MeshBasicMaterial).opacity = 0.14 + 0.16 * Math.sin(seconds * 0.4 + ray.phase) ** 2
    }
    for (const bird of flock) {
      bird.object.position.x = drift(bird.start, 2.4, seconds, 360)
      const flap = Math.sin(seconds * 6 + bird.phase) * 0.6
      bird.object.children[0]!.rotation.z = -flap
      bird.object.children[1]!.rotation.z = flap
    }
  }

  const sheet = async (layer: Layer, unit: number, index: number) => {
    const texture = await sources.texture(`${base}${layer.file}`)
    if (gone) return texture.dispose()
    texture.colorSpace = SRGBColorSpace
    const { x, y, z, width, height, scale } = placement(layer, unit)
    const plane = new PlaneGeometry(width, height)
    const mesh = new Mesh(plane, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }))
    mesh.name = `layer-${layer.name}`
    mesh.position.set(x, y, z)
    const shadow = new Mesh(plane, new MeshBasicMaterial({ map: texture, color: '#3a1e10', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }))
    shadow.name = `shadow-${layer.name}`
    shadow.position.set(SHADOW.u * scale, SHADOW.v * scale, -0.5)
    mesh.add(shadow)
    root.add(mesh)
    sheets.push({ mesh, name: layer.name, home: { x, y, scale }, phase: index * 1.9 })
  }

  const hang = (texture: Texture) => {
    if (gone) return texture.dispose()
    texture.colorSpace = SRGBColorSpace
    cover(texture, aspect)
    picture = texture
    scene.background = texture
    for (const child of [...root.children]) {
      root.remove(child)
      release(child)
    }
    beams = []
    flock = []
  }

  const layered = () =>
    sources
      .manifest(`${base}layers.json`)
      .then(({ unit, layers }) => Promise.all(layers.map((layer, index) => sheet(layer, unit, index))))
      .then(() => update(clock))

  const ready = sources
    .texture(`${base}${PICTURE}`)
    .then(hang, layered)
    .catch(() => undefined)

  update(0)

  return {
    root,
    ready,
    update,
    fit(next) {
      aspect = next
      if (picture) cover(picture, aspect)
    },
    dispose() {
      gone = true
      scene.remove(root)
      if (picture && scene.background === picture) scene.background = null
      picture?.dispose()
      release(root)
    },
  }
}
