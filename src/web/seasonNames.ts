import type { SeasonKey } from '../shared/types.js'
import type { Lang } from './i18n.js'

export const SEASON_NAMES: Record<Lang, Record<SeasonKey, string>> = {
  de: { winter: 'Winter', spring: 'Frühling', summer: 'Sommer', autumn: 'Herbst' },
  en: { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' },
}
