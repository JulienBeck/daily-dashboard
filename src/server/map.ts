import type { MapIsland, MapPayload, MapRoute, Translations } from '../shared/map.js'

export const DEFAULT_TITLE = 'Karte der bekannten Inseln'

const text = (raw: unknown) => (typeof raw === 'string' ? raw.trim() : '')

function translated(raw: unknown): { text: string; translations?: Translations } {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return { text: text(raw) }
  const source = raw as Record<string, unknown>
  const translations: Translations = {}
  for (const lang of ['de', 'en'] as const) if (text(source[lang])) translations[lang] = text(source[lang])
  const first = translations.de ?? translations.en ?? ''
  return first ? { text: first, translations } : { text: '' }
}

const fraction = (raw: unknown): number | null => {
  if (raw == null || raw === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null
}

export function parseMap(raw: unknown): MapPayload {
  const source = (raw ?? {}) as Record<string, unknown>
  const problems: string[] = []
  const islands: MapIsland[] = []

  for (const entry of Array.isArray(source.islands) ? source.islands : []) {
    const island = (entry ?? {}) as Record<string, unknown>
    const id = text(island.id)
    if (!id) {
      problems.push('Eine Insel ohne id wurde ausgelassen')
      continue
    }
    if (islands.some((known) => known.id === id)) {
      problems.push(`Die Insel ${id} steht doppelt, die zweite wurde ausgelassen`)
      continue
    }
    const size = Number(island.size ?? 1)
    const label = translated(island.label)
    islands.push({
      id,
      label: label.text || id,
      ...(label.translations ? { labels: label.translations } : {}),
      x: fraction(island.x),
      y: fraction(island.y),
      size: Number.isFinite(size) && size > 0 ? Math.min(size, 3) : 1,
      ports: [...new Set((Array.isArray(island.ports) ? island.ports : []).map(text).filter(Boolean))],
      ...(island.beyond === true ? { beyond: true } : {}),
    })
  }

  const known = new Set(islands.map((island) => island.id))
  const routes: MapRoute[] = []
  for (const entry of Array.isArray(source.routes) ? source.routes : []) {
    const route = (entry ?? {}) as Record<string, unknown>
    const from = text(route.from)
    const to = text(route.to)
    const via = text(route.via)
    const missing = [from, to].filter((id) => !known.has(id))
    if (missing.length > 0 || !via || from === to) {
      problems.push(
        missing.length > 0
          ? `Route ${from || '?'} → ${to || '?'}: unbekannte Insel ${missing.map((id) => id || '?').join(', ')}`
          : !via
            ? `Route ${from} → ${to}: ohne Schnittstelle (via)`
            : `Route ${from} → ${to}: führt auf dieselbe Insel`,
      )
      continue
    }
    routes.push({ from, to, via, label: text(route.label) || null })
  }

  const title = translated(source.title)
  return { title: title.text || DEFAULT_TITLE, ...(title.translations ? { titles: title.translations } : {}), islands, routes, problems }
}
