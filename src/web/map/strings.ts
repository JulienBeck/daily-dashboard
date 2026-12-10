import type { HarbourKind, ShipKind } from '../../shared/map.js'
import type { Lang } from '../questlog/strings.js'

export interface MapStrings {
  loading: string
  failed: (reason: string) => string
  empty: string
  legend: string
  /** Letters for north, east, south and west on the wind rose. */
  winds: [string, string, string, string]
  ships: Record<ShipKind, string>
  harbourHeading: string
  harbours: Record<HarbourKind, string>
  harbour: (protocol: string, island: string) => string
  beyond: (land: string) => string
  route: (from: string, to: string, via: string) => string
  close: string
}

const de: MapStrings = {
  loading: 'Die Karte wird entrollt …',
  failed: (reason) => `Die Karte ließ sich nicht laden: ${reason}`,
  empty: 'Noch keine Inseln verzeichnet — map.islands in der Konfiguration füllen.',
  legend: 'Zeichenerklärung',
  winds: ['N', 'O', 'S', 'W'],
  ships: {
    sloop: 'Schaluppe – leicht und schnell, eine Anfrage je Fahrt',
    galleon: 'Galeone – holt in einer Fahrt genau, was bestellt wurde',
    steamer: 'Raddampfer – die schwere Java-Linie, Sitzung an Bord',
    automaton: 'Automatenschiff – fährt von selbst, Werkzeuge an Bord',
    cog: 'Kogge – alle übrigen Wege',
  },
  harbourHeading: 'Häfen',
  harbours: {
    jetty: 'Steg',
    crane: 'Kranhafen',
    quay: 'Kaimauer',
    beacon: 'Funkfeuer',
    warehouse: 'Speicherhafen',
    anchorage: 'Ankerplatz',
  },
  harbour: (protocol, island) => `${protocol}-Hafen von ${island}`,
  beyond: (land) => `nach ${land} →`,
  route: (from, to, via) => `${from} → ${to} über ${via}`,
  close: 'Karte einrollen',
}

const en: MapStrings = {
  loading: 'Unrolling the chart …',
  failed: (reason) => `The chart could not be loaded: ${reason}`,
  empty: 'No islands charted yet — fill map.islands in the configuration.',
  legend: 'Legend',
  winds: ['N', 'E', 'S', 'W'],
  ships: {
    sloop: 'Sloop – light and quick, one request per voyage',
    galleon: 'Galleon – brings exactly what was ordered in one voyage',
    steamer: 'Paddle steamer – the heavy Java line, session on board',
    automaton: 'Automaton – sails by itself, tools on board',
    cog: 'Cog – every other passage',
  },
  harbourHeading: 'Harbours',
  harbours: {
    jetty: 'Jetty',
    crane: 'Crane harbour',
    quay: 'Quay',
    beacon: 'Radio beacon',
    warehouse: 'Warehouse harbour',
    anchorage: 'Anchorage',
  },
  harbour: (protocol, island) => `${protocol} harbour of ${island}`,
  beyond: (land) => `to ${land} →`,
  route: (from, to, via) => `${from} → ${to} via ${via}`,
  close: 'Roll up the chart',
}

export const mapStrings = (lang: Lang): MapStrings => (lang === 'de' ? de : en)
