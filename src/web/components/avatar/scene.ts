import {
  ACESFilmicToneMapping,
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  Box3,
  Color,
  HalfFloatType,
  type Material,
  type Mesh,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  type SkinnedMesh,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Slot } from '../../../shared/avatar.js'
import type { SeasonKey } from '../../../shared/types.js'
import { dress, type Hero, shareSkeleton } from './figure.js'
import { fitFigure, relative } from './framing.js'
import { hold } from './pose.js'
import { FinishPass, GlowPass } from './post.js'
import { aim, approach, type Spot, SPOTS, type View } from './spotlight.js'
import type { Hand } from './wardrobe.js'
import { createWorld } from './world/index.js'
import { lookFor } from './world/palette.js'

export interface Stage {
  show(parts: ReadonlySet<string>, hands: ReadonlySet<Hand>): void
  /** Moves the camera up to the part of the figure that wears `slot`, or back out for null. */
  spotlight(slot: Slot | null): void
  dispose(): void
}

interface Model {
  scene: Object3D
  animations: AnimationClip[]
}

/** The camera sits a little below the middle of the figure and looks up at it. */
const DROP = 0.32
/** … but never lower than this above the soles, or a close-up of the boots would look up through the floor. */
const KNEE = 0.4
const FOV = 22

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const models = new Map<string, Promise<Model>>()

function load(url: string): Promise<Model> {
  let model = models.get(url)
  if (!model) {
    model = loader.loadAsync(url)
    model.catch(() => models.delete(url))
    models.set(url, model)
  }
  return model
}

/** World directions of the figure's own key and rim light; aimed into view space whenever the camera moves. */
const HERO_KEY = new Vector3(2.2, 2.4, 3).normalize()
const HERO_RIM = new Vector3(-2.5, 1.2, -2).normalize()

function posed(figure: Object3D): Box3 {
  const body = figure.getObjectByName('body') ?? figure
  figure.updateMatrixWorld(true)
  body.traverse((node) => {
    const mesh = node as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    mesh.skeleton.update()
    mesh.computeBoundingBox()
  })
  return new Box3().setFromObject(body)
}

// ---------------------------------------------------------------------------
// The theatre: renderer, city and figure, built once and kept between visits.
// Closing the profile parks it (no frames, small buffers); opening it again
// only hangs the canvas back in, without loading, building or compiling.

interface Theatre {
  /** Hangs the canvas into `host` and starts playing; returns the way to park it again. */
  attach(host: HTMLElement, focus: HTMLElement | null, still: boolean): () => void
  show(parts: ReadonlySet<string>, hands: ReadonlySet<Hand>): void
  spotlight(slot: Slot | null): void
  destroy(): void
}

let kept: { key: string; theatre: Promise<Theatre> } | null = null

function theatreFor(url: string, season: SeasonKey): Promise<Theatre> {
  const key = `${url}|${season}`
  if (kept?.key === key) return kept.theatre
  kept?.theatre.then((old) => old.destroy(), () => undefined)
  const entry = { key, theatre: build(url, season) }
  entry.theatre.catch(() => {
    if (kept === entry) kept = null
  })
  kept = entry
  return entry.theatre
}

/** Loads and builds everything ahead of time, so the profile can open at once. */
export async function prepareStage(url: string, season: SeasonKey): Promise<void> {
  await theatreFor(url, season)
}

export async function createStage(
  host: HTMLElement,
  url: string,
  still: boolean,
  focus: HTMLElement | null = null,
  season: SeasonKey = 'winter',
): Promise<Stage> {
  const theatre = await theatreFor(url, season)
  const park = theatre.attach(host, focus, still)
  return {
    show: (parts, hands) => theatre.show(parts, hands),
    spotlight: (slot) => theatre.spotlight(slot),
    dispose: park,
  }
}

async function build(url: string, season: SeasonKey): Promise<Theatre> {
  const model = await load(url)
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  try {
    return await open(renderer, model, season)
  } catch (error) {
    renderer.dispose()
    throw error
  }
}

async function open(renderer: WebGLRenderer, model: Model, season: SeasonKey): Promise<Theatre> {
  const look = lookFor(season)
  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = look.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  const world = createWorld(renderer, scene, season)

  const hero: Hero = {
    uHeroKeyDir: { value: new Vector3() },
    uHeroKeyColour: { value: new Color(look.key.colour).multiplyScalar(look.key.intensity) },
    uHeroRimDir: { value: new Vector3() },
    uHeroRimColour: { value: new Color(look.rim.colour).multiplyScalar(look.rim.intensity) },
  }
  const figure = clone(model.scene)
  const skeletons = shareSkeleton(figure)
  dress(figure, hero)
  scene.add(figure)

  const mixer = new AnimationMixer(figure)
  const idle = model.animations.find((clip) => clip.name === 'idle')
  const grip = model.animations.find((clip) => clip.name === 'grip')
  let actions: AnimationAction[] = []
  let held: string | null = null
  let still = false
  const pose = (hands: ReadonlySet<Hand>) => {
    const key = [...hands].sort().join('')
    if (!idle || key === held) return
    held = key
    const time = actions[0]?.time ?? 0
    for (const action of actions) {
      action.stop()
      mixer.uncacheAction(action.getClip())
    }
    actions = hold(idle, grip, hands).map((clip) => {
      const action = mixer.clipAction(clip)
      action.time = time
      action.paused = still
      return action.play()
    })
    mixer.update(0)
  }
  pose(new Set())

  const bounds = posed(figure)
  const size = bounds.getSize(new Vector3())
  const centre = bounds.getCenter(new Vector3())
  const camera = new PerspectiveCamera(FOV, 1, 0.3, 4000)
  const bones = new Map<string, Bone>()
  figure.traverse((node) => {
    if ((node as Bone).isBone) bones.set(node.name, node as Bone)
  })

  // The camera eases from where it is towards a goal: the whole figure, or the
  // part a slot in the character sheet points at, followed as the figure moves.
  const whole: View = { target: centre, distance: 1 }
  const view: View = { target: centre.clone(), distance: 1 }
  const close: View = { target: new Vector3(), distance: 1 }
  let spot: Spot | null = null
  const goal = (): View => {
    if (!spot || !aim(spot, (name) => bones.get(name), close.target)) return whole
    close.distance = whole.distance / spot.zoom
    return close
  }
  const place = () => {
    // nearer in, the camera drops less, so it keeps looking up at the same angle
    const height = Math.max(view.target.y - (DROP * view.distance) / whole.distance, bounds.min.y + KNEE)
    camera.position.set(view.target.x, height, view.target.z + view.distance)
    camera.lookAt(view.target)
    camera.updateMatrixWorld()
    hero.uHeroKeyDir.value.copy(HERO_KEY).transformDirection(camera.matrixWorldInverse)
    hero.uHeroRimDir.value.copy(HERO_RIM).transformDirection(camera.matrixWorldInverse)
  }

  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new GlowPass(new Vector2(256, 256), look.bloom.strength, 0.6, look.bloom.threshold)
  composer.addPass(bloom)
  const finish = new FinishPass(bloom)
  composer.addPass(finish)

  let focus: HTMLElement | null = null
  const fit = () => {
    const width = canvas.clientWidth || 240
    const height = canvas.clientHeight || 340
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(width, height)
    world.resize(height * renderer.getPixelRatio(), FOV)
    camera.aspect = width / height
    const area = focus ? relative(focus.getBoundingClientRect(), canvas.getBoundingClientRect()) : null
    const { distance, offsetX, offsetY } = fitFigure({ width, height }, area, { width: size.x, height: size.y }, camera.fov)
    camera.setViewOffset(width, height, offsetX, offsetY, width, height)
    camera.updateProjectionMatrix()
    // a close-up keeps its share of the new distance
    view.distance *= distance / whole.distance
    whole.distance = distance
    place()
  }

  let turn = 0
  let spin = 0
  let dragging: number | null = null
  const down = (event: PointerEvent) => {
    dragging = event.clientX
    spin = 0
    canvas.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    if (dragging === null) return
    const step = (event.clientX - dragging) * 0.012
    turn += step
    spin = step
    dragging = event.clientX
  }
  const up = () => {
    dragging = null
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)

  const resize = new ResizeObserver(fit)
  const timer = new Timer()
  let frame = 0
  const draw = () => {
    timer.update()
    const delta = timer.getDelta()
    mixer.update(delta)
    world.update(still ? 12 : timer.getElapsed())
    if (dragging === null) {
      turn += spin
      spin *= 0.92
    }
    figure.rotation.y = turn
    if (spot) figure.updateMatrixWorld()
    approach(view, goal(), delta, still)
    place()
    composer.render(delta)
    frame = requestAnimationFrame(draw)
  }

  // Compile every shader now, in parallel where the browser can, and draw one
  // small frame so geometry and textures are on the GPU before anyone looks.
  // All items are still visible at this point, so changing equipment later
  // never has to compile anything either.
  fit()
  await renderer.compileAsync(scene, camera)
  composer.render(0)
  composer.setSize(1, 1)

  let lease: object | null = null
  const park = () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    canvas.remove()
    dragging = null
    // the full-size buffers are the bulk of the memory; they come back on the next fit
    composer.setSize(1, 1)
  }

  return {
    attach(host, around, quiet) {
      if (lease) park()
      const own = {}
      lease = own
      focus = around
      still = quiet
      for (const action of actions) action.paused = still
      turn = 0
      spin = 0
      spot = null
      host.appendChild(canvas)
      resize.observe(canvas)
      if (focus) resize.observe(focus)
      fit()
      view.target.copy(whole.target)
      view.distance = whole.distance
      place()
      timer.reset()
      draw()
      return () => {
        if (lease !== own) return
        lease = null
        park()
      }
    },
    show(parts, hands) {
      figure.traverse((node) => {
        if ((node as Mesh).isMesh) node.visible = parts.has(node.name) || parts.has(node.parent?.name ?? '')
      })
      pose(hands)
    },
    spotlight(slot) {
      spot = slot ? SPOTS[slot] : null
    },
    destroy() {
      if (lease) park()
      lease = null
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      mixer.stopAllAction()
      for (const skeleton of skeletons) skeleton.dispose()
      figure.traverse((node) => {
        const materials = (node as Mesh).material
        if (materials) for (const material of [materials].flat() as Material[]) material.dispose()
      })
      world.dispose()
      bloom.dispose()
      finish.dispose()
      composer.dispose()
      target.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
