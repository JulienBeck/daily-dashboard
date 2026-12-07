import { Bone, BufferGeometry, Group, Matrix4, MeshStandardMaterial, Skeleton, SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'
import { shareSkeleton } from './figure.js'

function part(bones: Bone[], inverses?: Matrix4[]) {
  const mesh = new SkinnedMesh(new BufferGeometry(), new MeshStandardMaterial())
  // with a bind matrix given, three keeps the inverses instead of recomputing them
  mesh.bind(new Skeleton(bones, inverses?.map((matrix) => matrix.clone())), new Matrix4())
  return mesh
}

describe('shareSkeleton', () => {
  it('lets parts with the same bones and bind pose share one skeleton', () => {
    const bones = [new Bone(), new Bone()]
    bones[0]!.add(bones[1]!)
    bones[1]!.position.set(0, 1, 0)
    const root = new Group().add(bones[0]!)
    const inverses = [new Matrix4(), new Matrix4().makeTranslation(0, -1, 0)]
    const body = part(bones, inverses)
    const shirt = part(bones, inverses)
    const boots = part(bones, inverses)
    root.add(body, shirt, boots)

    const kept = shareSkeleton(root)

    expect(kept).toHaveLength(1)
    expect(shirt.skeleton).toBe(body.skeleton)
    expect(boots.skeleton).toBe(body.skeleton)
  })

  it('keeps a part bound in another pose on its own skeleton', () => {
    const bones = [new Bone()]
    const root = new Group().add(bones[0]!)
    const body = part(bones, [new Matrix4()])
    const odd = part(bones, [new Matrix4().makeTranslation(0, 0.5, 0)])
    root.add(body, odd)

    const kept = shareSkeleton(root)

    expect(kept).toHaveLength(2)
    expect(odd.skeleton).not.toBe(body.skeleton)
  })
})
