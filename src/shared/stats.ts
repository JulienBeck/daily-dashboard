import type { ItemDef } from './avatar.js'

export type Stat = 'stamina' | 'strength' | 'agility' | 'intellect' | 'spirit'

export type Stats = Record<Stat, number>

export const STATS: readonly { stat: Stat; label: string; effect: string }[] = [
  { stat: 'stamina', label: 'Stamina', effect: 'Increases total health.' },
  { stat: 'strength', label: 'Strength', effect: 'Increases attack power and parry.' },
  { stat: 'agility', label: 'Agility', effect: 'Increases attack power and dodge.' },
  { stat: 'intellect', label: 'Intellect', effect: 'Increases spell power and healing.' },
  { stat: 'spirit', label: 'Spirit', effect: 'Increases health and mana regeneration out of combat.' },
]

export const BASE_STAT = 10
export const STAT_PER_LEVEL = 1

const each = (value: (stat: Stat) => number): Stats =>
  Object.fromEntries(STATS.map(({ stat }) => [stat, value(stat)])) as Stats

export const baseStats = (level: number): Stats =>
  each(() => BASE_STAT + Math.max(0, Math.floor(level) - 1) * STAT_PER_LEVEL)

export const bonusStats = (items: readonly (ItemDef | undefined)[]): Stats =>
  each((stat) => items.reduce((sum, item) => sum + (item?.bonus?.[stat] ?? 0), 0))
