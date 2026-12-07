import type { Object3D, Vector3 } from 'three'
import type { Slot } from '../../../shared/avatar.js'

// Close-ups for the character sheet: a click on an equipment slot moves the
// camera up to the part of the figure that wears it.

export interface Spot {
  /** The camera aims at the middle of these bones … */
  bones: readonly string[]
  /** … this far above it (below when negative), in metres … */
  lift: number
  /** … from this many times closer than the view of the whole figure. */
  zoom: number
}

export const SPOTS: Record<Slot, Spot> = {
  head: { bones: ['head'], lift: 0.09, zoom: 3.2 },
  shoulders: { bones: ['upperarm_l', 'upperarm_r'], lift: 0, zoom: 1.9 },
  chest: { bones: ['spine_03'], lift: -0.04, zoom: 2.1 },
  // the right hand, which also holds the weapon and so is the one in front
  gloves: { bones: ['hand_r'], lift: -0.07, zoom: 3 },
  legs: { bones: ['calf_l', 'calf_r'], lift: 0.06, zoom: 1.4 },
  boots: { bones: ['foot_l', 'foot_r'], lift: -0.03, zoom: 2.6 },
  // the blades point down and forward, so the frame reaches below the hand
  mainHand: { bones: ['hand_r'], lift: -0.18, zoom: 2 },
  offHand: { bones: ['hand_l'], lift: -0.14, zoom: 2 },
}

/** What the camera looks at, and from how far. */
export interface View {
  target: Vector3
  distance: number
}

/** Writes the point a spot looks at into `out`, from where the bones are now; null if the model lacks one. */
export function aim(spot: Spot, find: (name: string) => Object3D | undefined, out: Vector3): Vector3 | null {
  out.set(0, 0, 0)
  for (const name of spot.bones) {
    const bone = find(name)
    if (!bone) return null
    out.x += bone.matrixWorld.elements[12]!
    out.y += bone.matrixWorld.elements[13]!
    out.z += bone.matrixWorld.elements[14]!
  }
  out.divideScalar(spot.bones.length)
  out.y += spot.lift
  return out
}

/** How fast the camera closes in: most of the way within half a second. */
const RATE = 7

/**
 * Moves `view` towards `goal` by one frame of `delta` seconds: fast at first and
 * settling gently, so a new goal halfway through just bends the path. Distance
 * eases in proportion, so zooming in feels as even as zooming out. People who
 * asked for less motion get the cut without the ride.
 */
export function approach(view: View, goal: View, delta: number, still: boolean) {
  const step = still ? 1 : 1 - Math.exp(-Math.max(delta, 0) * RATE)
  view.target.lerp(goal.target, step)
  view.distance = Math.exp(Math.log(view.distance) + (Math.log(goal.distance) - Math.log(view.distance)) * step)
}
