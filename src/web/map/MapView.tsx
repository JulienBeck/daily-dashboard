import { useMemo } from 'react'
import type { MapPayload } from '../../shared/map.js'
import { shipFor, type ShipKind } from '../../shared/map.js'
import parchment from '../assets/questlog/parchment-fill.webp'
import { hash, HEIGHT, layout, type Layout, type PlacedRoute, WIDTH } from './layout.js'
import { Ship } from './ships.js'
import type { MapStrings } from './strings.js'

const INK = '#3a2608'
const SERIF = 'Caudex, Georgia, serif'
const SCRIPT = "'Herr Von Muellerhoff', Caudex, cursive"

function Waves({ placed }: { placed: Layout }) {
  const marks: { x: number; y: number }[] = []
  for (let y = 70; y < HEIGHT - 40; y += 64) {
    for (let x = 60 + ((y / 64) % 2) * 40; x < WIDTH - 40; x += 92) {
      const jitter = hash(`${x}:${y}`)
      const at = { x: x + (jitter % 30) - 15, y: y + ((jitter >>> 8) % 20) - 10 }
      if (placed.islands.some((island) => Math.hypot(island.x - at.x, island.y - at.y) < island.r * 1.9)) continue
      marks.push(at)
    }
  }
  return (
    <g stroke="rgba(58,38,8,0.28)" strokeWidth="1.1" fill="none" strokeLinecap="round">
      {marks.map(({ x, y }) => (
        <path key={`${x}:${y}`} d={`M${x - 9} ${y}q4.5-4 9 0t9 0`} />
      ))}
    </g>
  )
}

function Compass() {
  const points = [0, 90, 180, 270]
  return (
    <g transform={`translate(${WIDTH - 120} 120)`} aria-hidden="true">
      <circle r="58" fill="none" stroke={INK} strokeWidth="1.2" />
      <circle r="50" fill="none" stroke={INK} strokeWidth="0.6" strokeDasharray="2 4" />
      {[45, 135, 225, 315].map((angle) => (
        <path key={angle} d="M0-34 6 0 0 6-6 0z" fill="#c9a46a" stroke={INK} strokeWidth="0.8" transform={`rotate(${angle})`} />
      ))}
      {points.map((angle) => (
        <path key={angle} d="M0-54 9 0 0 9-9 0z" fill={angle === 0 ? '#a8321e' : '#e9d8b0'} stroke={INK} strokeWidth="1" transform={`rotate(${angle})`} />
      ))}
      <circle r="4" fill={INK} />
      <text y="-64" textAnchor="middle" fontFamily={SERIF} fontSize="18" fill={INK}>
        N
      </text>
    </g>
  )
}

function Route({ route, reducedMotion, title }: { route: PlacedRoute; reducedMotion: boolean; title: string }) {
  const flip = route.upsideDown ? 'scale(1 -1)' : undefined
  const duration = `${Math.max(14, Math.round(route.length / 16))}s`
  return (
    <g data-route={`${route.from}>${route.to}`} data-via={route.via}>
      <title>{title}</title>
      <path d={route.path} fill="none" stroke="rgba(58,38,8,0.65)" strokeWidth="1.6" strokeDasharray="7 6" />
      {route.label ? (
        <text x={route.mid.x} y={route.mid.y - 22} textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize="14" fill={INK}>
          {route.label}
        </text>
      ) : null}
      {reducedMotion ? (
        <g transform={`translate(${route.mid.x} ${route.mid.y}) rotate(${route.mid.angle})${flip ? ` ${flip}` : ''}`}>
          <Ship kind={route.ship} />
        </g>
      ) : (
        <g>
          <g transform={flip}>
            <Ship kind={route.ship} />
          </g>
          <animateMotion dur={duration} repeatCount="indefinite" rotate="auto" path={route.path} />
          <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.92;1" dur={duration} repeatCount="indefinite" />
        </g>
      )}
    </g>
  )
}

function Legend({ protocols, strings }: { protocols: string[]; strings: MapStrings }) {
  const kinds = new Map<ShipKind, string[]>()
  for (const protocol of protocols) {
    const kind = shipFor(protocol)
    kinds.set(kind, [...(kinds.get(kind) ?? []), protocol])
  }
  const rows = [...kinds.entries()]
  const height = 58 + rows.length * 54
  return (
    <g transform={`translate(40 ${HEIGHT - height - 30})`} aria-label={strings.legend}>
      <rect width="520" height={height} rx="6" fill="rgba(244,231,197,0.85)" stroke={INK} strokeWidth="1.4" />
      <rect x="6" y="6" width="508" height={height - 12} rx="4" fill="none" stroke={INK} strokeWidth="0.6" />
      <text x="260" y="36" textAnchor="middle" fontFamily={SERIF} fontSize="20" fontWeight="bold" fill={INK}>
        {strings.legend}
      </text>
      {rows.map(([kind, names], index) => (
        <g key={kind} transform={`translate(0 ${66 + index * 54})`} data-legend={kind}>
          <g transform="translate(50 0)">
            <Ship kind={kind} />
          </g>
          <text x="96" y="-4" fontFamily={SERIF} fontSize="16" fontWeight="bold" fill={INK}>
            {names.join(', ')}
          </text>
          <text x="96" y="16" fontFamily={SERIF} fontStyle="italic" fontSize="14" fill={INK}>
            {strings.ships[kind]}
          </text>
        </g>
      ))}
    </g>
  )
}

interface Props {
  map: MapPayload
  strings: MapStrings
  reducedMotion: boolean
}

export function MapView({ map, strings, reducedMotion }: Props) {
  const placed = useMemo(() => layout(map), [map])
  const labelOf = (id: string) => placed.islands.find((island) => island.id === id)?.label ?? id

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={map.title} className="size-full">
      <defs>
        <radialGradient id="map-vignette" cx="50%" cy="50%" r="75%">
          <stop offset="0.55" stopColor="rgba(120,80,30,0)" />
          <stop offset="1" stopColor="rgba(90,55,15,0.55)" />
        </radialGradient>
        <radialGradient id="map-sand" cx="45%" cy="40%" r="70%">
          <stop offset="0" stopColor="#efdcab" />
          <stop offset="1" stopColor="#cfae6e" />
        </radialGradient>
        <radialGradient id="map-meadow" cx="45%" cy="40%" r="70%">
          <stop offset="0" stopColor="#a9b26a" />
          <stop offset="1" stopColor="#7d8a46" />
        </radialGradient>
      </defs>

      <image href={parchment} x="0" y="0" width={WIDTH} height={HEIGHT} preserveAspectRatio="xMidYMid slice" />
      <rect width={WIDTH} height={HEIGHT} fill="url(#map-vignette)" />
      <rect x="18" y="18" width={WIDTH - 36} height={HEIGHT - 36} fill="none" stroke={INK} strokeWidth="2.4" />
      <rect x="28" y="28" width={WIDTH - 56} height={HEIGHT - 56} fill="none" stroke={INK} strokeWidth="0.8" />

      <Waves placed={placed} />

      {placed.islands.map((island) => (
        <g key={island.id} data-island={island.id}>
          <path d={island.coast} fill="none" stroke="rgba(58,38,8,0.10)" strokeWidth="34" strokeLinejoin="round" />
          <path d={island.coast} fill="none" stroke="rgba(58,38,8,0.16)" strokeWidth="18" strokeLinejoin="round" />
          <path d={island.coast} fill="url(#map-sand)" stroke={INK} strokeWidth="1.6" />
          <path d={island.meadow} fill="url(#map-meadow)" stroke="rgba(58,38,8,0.5)" strokeWidth="0.8" />
        </g>
      ))}

      {placed.routes.map((route) => (
        <Route
          key={route.key}
          route={route}
          reducedMotion={reducedMotion}
          title={strings.route(labelOf(route.from), labelOf(route.to), route.via)}
        />
      ))}

      {placed.harbours.map((harbour) => {
        const degrees = (harbour.angle * 180) / Math.PI
        const outward = { x: Math.cos(harbour.angle), y: Math.sin(harbour.angle) }
        return (
          <g key={`${harbour.island}:${harbour.protocol}`} data-harbour={`${harbour.island}:${harbour.protocol}`}>
            <title>{strings.harbour(harbour.protocol, labelOf(harbour.island))}</title>
            <g transform={`translate(${harbour.x} ${harbour.y}) rotate(${degrees})`}>
              <rect x="-8" y="-3" width="18" height="6" fill="#8a5a2b" stroke={INK} strokeWidth="0.8" />
              <path d="M10-6v12M4-6v12" stroke={INK} strokeWidth="1.4" />
            </g>
            <circle cx={harbour.x} cy={harbour.y} r="4" fill="#a8321e" stroke={INK} strokeWidth="0.8" />
            <text
              x={harbour.x + outward.x * 22}
              y={harbour.y + outward.y * 22 + 4}
              textAnchor={outward.x > 0.3 ? 'start' : outward.x < -0.3 ? 'end' : 'middle'}
              fontFamily={SERIF}
              fontStyle="italic"
              fontSize="13"
              fill={INK}
              stroke="rgba(244,231,197,0.85)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {harbour.protocol}
            </text>
          </g>
        )
      })}

      {placed.islands.map((island) => (
        <text
          key={`${island.id}-label`}
          x={island.x}
          y={island.y + 6}
          textAnchor="middle"
          fontFamily={SERIF}
          fontWeight="bold"
          fontSize={Math.round(15 + island.r / 14)}
          fill={INK}
          stroke="rgba(239,220,171,0.9)"
          strokeWidth="4"
          paintOrder="stroke"
        >
          {island.label}
        </text>
      ))}

      <text x="70" y="104" fontFamily={SCRIPT} fontSize="64" fill={INK}>
        {map.title}
      </text>
      <Compass />
      {placed.protocols.length > 0 ? <Legend protocols={placed.protocols} strings={strings} /> : null}

      {map.islands.length === 0 ? (
        <text x={WIDTH / 2} y={HEIGHT / 2} textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize="24" fill={INK}>
          {strings.empty}
        </text>
      ) : null}
      {map.problems.map((problem, index) => (
        <text key={problem} x={WIDTH - 50} y={HEIGHT - 50 - index * 20} textAnchor="end" fontFamily={SERIF} fontSize="13" fill="#a8321e">
          {problem}
        </text>
      ))}
    </svg>
  )
}
