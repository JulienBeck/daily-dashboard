import { type Mesh, type MeshBasicMaterial, Scene, Texture } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { cover, createBackdrop, drift, EYE, type Manifest, motion, PICTURE, place, placement, type Sources } from './backdrop.js'

const manifest: Manifest = {
  unit: 100,
  layers: [
    { name: 'hills', file: 'hills.webp', distance: 330, rect: [-38, 38, -16, 4] },
    { name: 'banks', file: 'banks.webp', distance: 92, rect: [-38, 38, -16, 1] },
  ],
}

function sources(overrides: Partial<Sources> = {}) {
  const textures: Texture[] = []
  return {
    textures,
    sources: {
      manifest: vi.fn(async () => manifest),
      texture: vi.fn(async (url: string) => {
        if (url.endsWith(PICTURE)) throw new Error('404')
        const texture = new Texture()
        vi.spyOn(texture, 'dispose')
        textures.push(texture)
        return texture
      }),
      ...overrides,
    } satisfies Sources,
  }
}

describe('place', () => {
  it('scales view units with the distance so every layer lines up from the eye', () => {
    expect(place(2, 3, 100)).toEqual({ x: 2, y: EYE.y + 3, z: EYE.z - 100, scale: 1 })
    expect(place(2, 3, 300)).toEqual({ x: 6, y: EYE.y + 9, z: EYE.z - 300, scale: 3 })
  })

  it('sizes a layer from its rectangle', () => {
    expect(placement({ name: 'x', file: 'x', distance: 200, rect: [-10, 30, -16, 4] }, 100)).toEqual({
      x: 20,
      y: EYE.y - 12,
      z: EYE.z - 200,
      scale: 2,
      width: 80,
      height: 40,
    })
  })
})

describe('motion', () => {
  it('rests at the start and sways over time', () => {
    expect(motion('banks', 0, 0).u).toBe(0)
    expect(Math.abs(motion('banks', 10, 0).u)).toBeGreaterThan(0)
  })

  it('lets the waves bob and roll while the city only sways', () => {
    const waves = Array.from({ length: 60 }, (_, second) => motion('front-waves', second, 0))
    const city = Array.from({ length: 60 }, (_, second) => motion('city', second, 0))
    expect(Math.max(...waves.map((step) => Math.abs(step.v)))).toBeGreaterThan(0.1)
    expect(Math.max(...waves.map((step) => Math.abs(step.roll)))).toBeGreaterThan(0)
    expect(city.every((step) => step.v === 0 && step.roll === 0)).toBe(true)
  })

  it('moves near sheets further than far ones', () => {
    const reach = (name: string) => Math.max(...Array.from({ length: 400 }, (_, second) => Math.abs(motion(name, second, 0).u)))
    expect(reach('banks')).toBeGreaterThan(reach('city'))
    expect(reach('city')).toBeGreaterThan(reach('hills'))
    expect(reach('unknown')).toBeGreaterThan(0)
  })
})

describe('drift', () => {
  it('moves forward and wraps around the span', () => {
    expect(drift(0, 1, 10, 100)).toBe(10)
    expect(drift(0, 1, 60, 100)).toBe(-40)
    expect(drift(-45, 2, 0, 100)).toBe(-45)
    expect(drift(0, -1, 60, 100)).toBe(40)
  })
})

const painting = () => {
  const texture = new Texture({ width: 1600, height: 1200 } as unknown as HTMLImageElement)
  vi.spyOn(texture, 'dispose')
  return texture
}

describe('cover', () => {
  it('spans the full width of a wide canvas and crops top and bottom evenly', () => {
    const texture = painting()
    cover(texture, 2)
    expect(texture.repeat.x).toBe(1)
    expect(texture.repeat.y).toBeCloseTo(2 / 3)
    expect(texture.offset.x).toBe(0)
    expect(texture.offset.y).toBeCloseTo(1 / 6)
  })

  it('crops the sides of a narrow canvas instead of leaving bars', () => {
    const texture = painting()
    cover(texture, 1)
    expect(texture.repeat.x).toBeCloseTo(0.75)
    expect(texture.repeat.y).toBe(1)
    expect(texture.offset.x).toBeCloseTo(0.125)
    expect(texture.offset.y).toBe(0)
  })
})

describe('createBackdrop', () => {
  it('puts sky, sun, rays and terrace up at once', () => {
    const scene = new Scene()
    const backdrop = createBackdrop(scene, '/avatar/backdrop/', sources().sources)

    expect(scene.children).toContain(backdrop.root)
    for (const name of ['sky', 'sun', 'rays', 'terrace', 'bird']) expect(backdrop.root.getObjectByName(name), name).toBeDefined()
  })

  it('loads the paper layers from the manifest and stands them where the eye expects them', async () => {
    const { sources: from } = sources()
    const backdrop = createBackdrop(new Scene(), '/avatar/backdrop/', from)
    await backdrop.ready

    expect(from.manifest).toHaveBeenCalledWith('/avatar/backdrop/layers.json')
    expect(from.texture).toHaveBeenCalledWith('/avatar/backdrop/hills.webp')
    expect(from.texture).toHaveBeenCalledWith('/avatar/backdrop/banks.webp')
    const hills = backdrop.root.getObjectByName('layer-hills') as Mesh
    const expected = placement(manifest.layers[0]!, 100)
    expect(hills.position.z).toBe(expected.z)
    expect(hills.position.y).toBeCloseTo(expected.y)
    expect(hills.geometry.getAttribute('position').getX(1) - hills.geometry.getAttribute('position').getX(0)).toBeCloseTo(expected.width)
    const shadow = hills.getObjectByName('shadow-hills') as Mesh
    expect(shadow.position.x).toBeLessThan(0)
    expect(shadow.position.z).toBeLessThan(0)
    expect((shadow.material as MeshBasicMaterial).map).toBe((hills.material as MeshBasicMaterial).map)
  })

  it('sways the layers, flaps the birds and breathes the rays', async () => {
    const backdrop = createBackdrop(new Scene(), '/b/', sources().sources)
    await backdrop.ready
    const banks = backdrop.root.getObjectByName('layer-banks')!
    const hills = backdrop.root.getObjectByName('layer-hills')!
    const bird = backdrop.root.getObjectByName('bird')!
    const ray = backdrop.root.getObjectByName('ray') as Mesh
    const before = { banks: banks.position.x, hills: hills.position.x, bird: bird.position.x, wing: bird.children[1]!.rotation.z, ray: (ray.material as MeshBasicMaterial).opacity, turn: ray.rotation.z }

    backdrop.update(7.3)

    expect(banks.position.x).not.toBe(before.banks)
    expect(hills.position.x).not.toBe(before.hills)
    expect(bird.position.x).not.toBe(before.bird)
    expect(bird.children[0]!.rotation.z).toBe(-bird.children[1]!.rotation.z)
    expect(bird.children[1]!.rotation.z).not.toBe(before.wing)
    expect((ray.material as MeshBasicMaterial).opacity).not.toBe(before.ray)
    expect(ray.rotation.z).not.toBe(before.turn)
  })

  it('keeps the sky when the layers cannot be loaded', async () => {
    const backdrop = createBackdrop(new Scene(), '/b/', sources({ manifest: () => Promise.reject(new Error('404')) }).sources)

    await expect(backdrop.ready).resolves.toBeUndefined()
    expect(backdrop.root.getObjectByName('sky')).toBeDefined()
    expect(backdrop.root.getObjectByName('layer-hills')).toBeUndefined()
  })

  it('throws away layers that arrive after the stage is gone', async () => {
    const { sources: from, textures } = sources()
    const backdrop = createBackdrop(new Scene(), '/b/', from)
    backdrop.dispose()
    await backdrop.ready

    expect(backdrop.root.getObjectByName('layer-hills')).toBeUndefined()
    expect(textures).toHaveLength(2)
    for (const texture of textures) expect(texture.dispose).toHaveBeenCalled()
  })

  it('leaves the scene as it found it', async () => {
    const scene = new Scene()
    const backdrop = createBackdrop(scene, '/b/', sources().sources)
    await backdrop.ready
    const hills = backdrop.root.getObjectByName('layer-hills') as Mesh
    const geometry = vi.spyOn(hills.geometry, 'dispose')
    const texture = (hills.material as MeshBasicMaterial).map!

    backdrop.dispose()

    expect(scene.children).not.toContain(backdrop.root)
    expect(geometry).toHaveBeenCalled()
    expect(texture.dispose).toHaveBeenCalled()
  })

  describe('with a picture next to the layers', () => {
    const withPicture = (texture = painting()) => {
      const { sources: from } = sources()
      return { texture, from: { ...from, texture: vi.fn(async () => texture) } satisfies Sources }
    }

    it('hangs the picture behind the figure instead of the paper city', async () => {
      const { texture, from } = withPicture()
      const scene = new Scene()
      const backdrop = createBackdrop(scene, '/avatar/backdrop/', from)
      backdrop.fit(2)
      await backdrop.ready

      expect(from.texture).toHaveBeenCalledWith('/avatar/backdrop/picture.webp')
      expect(from.manifest).not.toHaveBeenCalled()
      expect(scene.background).toBe(texture)
      expect(texture.repeat.y).toBeCloseTo(2 / 3)
      expect(backdrop.root.children).toHaveLength(0)
      expect(() => backdrop.update(3)).not.toThrow()
    })

    it('refits the picture when the canvas changes shape', async () => {
      const { texture, from } = withPicture()
      const backdrop = createBackdrop(new Scene(), '/b/', from)
      backdrop.fit(2)
      await backdrop.ready

      backdrop.fit(1)

      expect(texture.repeat.x).toBeCloseTo(0.75)
    })

    it('takes the picture down again', async () => {
      const { texture, from } = withPicture()
      const scene = new Scene()
      const backdrop = createBackdrop(scene, '/b/', from)
      await backdrop.ready

      backdrop.dispose()

      expect(scene.background).toBeNull()
      expect(texture.dispose).toHaveBeenCalled()
    })

    it('throws away a picture that arrives after the stage is gone', async () => {
      const { texture, from } = withPicture()
      const scene = new Scene()
      const backdrop = createBackdrop(scene, '/b/', from)
      backdrop.dispose()
      await backdrop.ready

      expect(scene.background).toBeNull()
      expect(texture.dispose).toHaveBeenCalled()
    })
  })
})
