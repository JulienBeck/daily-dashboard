export interface MapIsland {
  id: string
  label: string
  x: number | null
  y: number | null
  size: number
  ports: string[]
}

export interface MapRoute {
  from: string
  to: string
  via: string
  label: string | null
}

export interface MapPayload {
  title: string
  islands: MapIsland[]
  routes: MapRoute[]
  problems: string[]
}

export type ShipKind = 'sloop' | 'galleon' | 'steamer' | 'cog'

const SHIPS: Record<string, ShipKind> = {
  rest: 'sloop',
  graphql: 'galleon',
  'advanced connector': 'steamer',
}

export function shipFor(protocol: string): ShipKind {
  return SHIPS[protocol.trim().toLowerCase()] ?? 'cog'
}
