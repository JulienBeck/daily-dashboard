import type { SeasonKey } from '../../../../shared/types.js'

export type Weather = 'snow' | 'petals' | 'motes' | 'leaves'

export interface Look {
  sky: { zenith: string; middle: string; horizon: string; glow: string }
  /** Points towards the sun; it sits low behind the gate so the city is backlit. */
  sun: { direction: [number, number, number]; colour: string; disc: number }
  clouds: { lit: string; shade: string; cover: number; speed: number }
  stars: number
  fog: { colour: string; density: number }
  hemisphere: { sky: string; ground: string; intensity: number }
  /** Moon or sun on the world; it also casts the figure's shadow. */
  light: { colour: string; intensity: number }
  /** The figure's own light, painted in its shader so it never touches the city. */
  key: { colour: string; intensity: number }
  rim: { colour: string; intensity: number }
  lamp: { colour: string; intensity: number }
  exposure: number
  /** Glow around everything brighter than `threshold`; daylight needs little of it. */
  bloom: { strength: number; threshold: number }
  snow: number
  weather: Weather
  birds: boolean
  grass: string
  foliage: string
  mountains: { near: string; far: string; snow: number }
  /** Broad-leaved trees down the causeway and in the city's gardens, crowns in these colours; none in winter. */
  trees: { crowns: readonly string[]; trunk: string } | null
}

const winter: Look = {
  sky: { zenith: '#0a1330', middle: '#22376a', horizon: '#6e7fae', glow: '#ff9d58' },
  sun: { direction: [0.16, 0.01, -1], colour: '#ffb67a', disc: 0 },
  clouds: { lit: '#b9909c', shade: '#26325a', cover: 0.5, speed: 0.012 },
  stars: 0.6,
  fog: { colour: '#56638e', density: 0.0018 },
  hemisphere: { sky: '#6577aa', ground: '#2a2633', intensity: 1.0 },
  light: { colour: '#a9bbee', intensity: 1.35 },
  key: { colour: '#ffd6a8', intensity: 1.15 },
  rim: { colour: '#a8c8ff', intensity: 0.7 },
  lamp: { colour: '#ffb15c', intensity: 1 },
  exposure: 0.95,
  bloom: { strength: 0.55, threshold: 0.95 },
  snow: 1,
  weather: 'snow',
  birds: false,
  grass: '#e8eef8',
  foliage: '#2f4a3e',
  mountains: { near: '#5d6788', far: '#8a90ad', snow: 1 },
  trees: null,
}

// A fresh, cool morning: clear light, a pale sky full of fair-weather clouds, the
// sun high up out of the picture, and the trees in blossom.
const spring: Look = {
  sky: { zenith: '#4f8fd8', middle: '#9cc6ee', horizon: '#e2f0ee', glow: '#fff3d6' },
  sun: { direction: [0.62, 0.55, -1], colour: '#fff8e6', disc: 1 },
  clouds: { lit: '#ffffff', shade: '#aebfd9', cover: 0.62, speed: 0.02 },
  stars: 0,
  fog: { colour: '#cddfe8', density: 0.0012 },
  hemisphere: { sky: '#dceaff', ground: '#6f8a4a', intensity: 1.45 },
  light: { colour: '#f4f7ff', intensity: 2.3 },
  key: { colour: '#fff5ea', intensity: 1.15 },
  rim: { colour: '#e6f2ff', intensity: 0.9 },
  lamp: { colour: '#ffc070', intensity: 0.1 },
  exposure: 1,
  bloom: { strength: 0.18, threshold: 1.3 },
  snow: 0,
  weather: 'petals',
  birds: true,
  grass: '#7fb050',
  foliage: '#4c7d3c',
  mountains: { near: '#7c93b0', far: '#b5c6d6', snow: 0.7 },
  trees: { crowns: ['#f08fb4', '#f5a9c6', '#ec7fa8', '#fbd0df', '#ffffff', '#f08fb4', '#9cc95e'], trunk: '#5b4a40' },
}

// High summer at noon: a deep blue sky with few clouds, hard warm sunlight from
// high above, little haze, and the trees in full dark leaf.
const summer: Look = {
  sky: { zenith: '#1a55b6', middle: '#4b8ad8', horizon: '#d9dcc8', glow: '#fff0c4' },
  sun: { direction: [0.3, 1.1, -1], colour: '#fff4d8', disc: 1 },
  clouds: { lit: '#ffffff', shade: '#b6c2d8', cover: 0.24, speed: 0.008 },
  stars: 0,
  fog: { colour: '#dcd8c4', density: 0.0009 },
  hemisphere: { sky: '#bcd4ff', ground: '#7a6a42', intensity: 1.2 },
  light: { colour: '#fff0d0', intensity: 3.1 },
  key: { colour: '#ffe9c8', intensity: 1.3 },
  rim: { colour: '#fff0c4', intensity: 1 },
  lamp: { colour: '#ffbf6a', intensity: 0 },
  exposure: 0.96,
  bloom: { strength: 0.14, threshold: 1.4 },
  snow: 0,
  weather: 'motes',
  birds: true,
  grass: '#6f9a3c',
  foliage: '#2f5a26',
  mountains: { near: '#5f7896', far: '#9fb3c8', snow: 0.15 },
  trees: { crowns: ['#3d7a2e', '#4a8b35', '#356d29', '#5a9a3e', '#2e6224'], trunk: '#4e3e30' },
}

const autumn: Look = {
  sky: { zenith: '#2c3563', middle: '#7a6a96', horizon: '#f2a265', glow: '#ffab5e' },
  sun: { direction: [0.2, 0.05, -1], colour: '#ffa458', disc: 1 },
  clouds: { lit: '#ffc08a', shade: '#5b4f72', cover: 0.55, speed: 0.014 },
  stars: 0.1,
  fog: { colour: '#b48c80', density: 0.0018 },
  hemisphere: { sky: '#c2a6c8', ground: '#4d3526', intensity: 1.2 },
  light: { colour: '#ffc48a', intensity: 1.9 },
  key: { colour: '#ffcf9c', intensity: 1.4 },
  rim: { colour: '#ffa96a', intensity: 1.2 },
  lamp: { colour: '#ffad55', intensity: 0.7 },
  exposure: 1,
  bloom: { strength: 0.42, threshold: 1.0 },
  snow: 0,
  weather: 'leaves',
  birds: true,
  grass: '#8c7a3c',
  foliage: '#9a4f22',
  mountains: { near: '#6c5a78', far: '#a08aa0', snow: 0.5 },
  trees: { crowns: ['#d2642a', '#e4a031', '#b8461f', '#cc7d2a', '#9e3a1c'], trunk: '#4a3a30' },
}

export const LOOKS: Record<SeasonKey, Look> = { winter, spring, summer, autumn }

export const lookFor = (season: SeasonKey): Look => LOOKS[season] ?? winter
