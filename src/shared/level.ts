export const FIRST_LEVEL = 1000
export const STEP = 250

export interface Progress {
  level: number
  into: number
  needed: number
}

export const neededFor = (level: number) => FIRST_LEVEL + (level - 1) * STEP

export function progressOf(experience: number): Progress {
  let left = Math.max(0, Math.floor(experience))
  let level = 1
  while (left >= neededFor(level)) {
    left -= neededFor(level)
    level += 1
  }
  return { level, into: left, needed: neededFor(level) }
}
