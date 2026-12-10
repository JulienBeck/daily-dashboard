export type Translations = Partial<Record<'de' | 'en', string>>

export interface MapIsland {
  id: string
  label: string
  labels?: Translations
  x: number | null
  y: number | null
  size: number
  ports: string[]
  beyond?: boolean
}

export interface MapRoute {
  from: string
  to: string
  via: string
  label: string | null
}

export interface MapPayload {
  title: string
  titles?: Translations
  islands: MapIsland[]
  routes: MapRoute[]
  problems: string[]
}

export type ShipKind = 'sloop' | 'galleon' | 'steamer' | 'automaton' | 'cog'

const SHIPS: Record<string, ShipKind> = {
  rest: 'sloop',
  graphql: 'galleon',
  'advanced connector': 'steamer',
  mcp: 'automaton',
}

export function shipFor(protocol: string): ShipKind {
  return SHIPS[protocol.trim().toLowerCase()] ?? 'cog'
}

export type HarbourKind = 'jetty' | 'crane' | 'quay' | 'beacon' | 'warehouse' | 'anchorage'

const HARBOURS: Record<string, HarbourKind> = {
  rest: 'jetty',
  graphql: 'crane',
  'advanced connector': 'quay',
  mcp: 'beacon',
  jdbc: 'warehouse',
  storage: 'warehouse',
  wal: 'warehouse',
}

export function harbourFor(protocol: string): HarbourKind {
  return HARBOURS[protocol.trim().toLowerCase()] ?? 'anchorage'
}
