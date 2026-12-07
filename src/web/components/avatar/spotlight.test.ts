import { Bone, Group, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { SLOTS } from '../../../shared/avatar.js'
import { aim, approach, SPOTS, type View } from './spotlight.js'

function rig() {
  const root = new Group()
  const bones = new Map<string, Bone>()
  for (const [name, x, y] of [['hand_l', 0.3, 0.9], ['hand_r', -0.3, 0.9], ['foot_l', 0.1, 0.1], ['foot_r', -0.1, 0.1]] as const) {
    const bone = new Bone()
    bone.name = name
    bone.position.set(x, y, 0)
    root.add(bone)
    bones.set(name, bone)
  }
  root.updateMatrixWorld(true)
  return { root, find: (name: string) => bones.get(name) }
}

describe('SPOTS', () => {
  it('has a close-up for every equipment slot, always nearer than the whole figure', () => {
    for (const { slot } of SLOTS) {
      expect(SPOTS[slot].bones.length).toBeGreaterThan(0)
      expect(SPOTS[slot].zoom).toBeGreaterThan(1)
    }
  })
})

describe('aim', () => {
  it('looks at the middle of the bones, lifted as the spot says', () => {
    const { find } = rig()

    const point = aim({ bones: ['foot_l', 'foot_r'], lift: -0.03, zoom: 2 }, find, new Vector3())

    expect(point?.x).toBeCloseTo(0)
    expect(point?.y).toBeCloseTo(0.07)
  })

  it('follows the bones when the figure turns', () => {
    const { root, find } = rig()
    root.rotation.y = Math.PI
    root.updateMatrixWorld(true)

    const point = aim({ bones: ['hand_r'], lift: 0, zoom: 2 }, find, new Vector3())

    expect(point?.x).toBeCloseTo(0.3)
  })

  it('gives up on a model without the bones', () => {
    const { find } = rig()

    expect(aim({ bones: ['tail'], lift: 0, zoom: 2 }, find, new Vector3())).toBeNull()
  })
})

describe('approach', () => {
  const views = () => ({
    view: { target: new Vector3(0, 1, 0), distance: 8 } as View,
    goal: { target: new Vector3(-0.3, 0.8, 0), distance: 2 } as View,
  })

  it('closes most of the way within half a second and keeps easing in', () => {
    const { view, goal } = views()

    for (let i = 0; i < 30; i++) approach(view, goal, 1 / 60, false)

    expect(view.target.distanceTo(goal.target)).toBeLessThan(0.02)
    expect(view.distance).toBeLessThan(2.2)
    expect(view.distance).toBeGreaterThan(2)
  })

  it('moves only part of the way in one frame', () => {
    const { view, goal } = views()

    approach(view, goal, 1 / 60, false)

    expect(view.distance).toBeLessThan(8)
    expect(view.distance).toBeGreaterThan(6.5)
  })

  it('cuts straight to the goal for people who asked for less motion', () => {
    const { view, goal } = views()

    approach(view, goal, 1 / 60, true)

    expect(view.target.equals(goal.target)).toBe(true)
    expect(view.distance).toBeCloseTo(2)
  })
})
