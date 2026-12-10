import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MapPayload } from '../../shared/map.js'
import { harbourFor, type HarbourKind, shipFor, type ShipKind } from '../../shared/map.js'
import { FeatureMark, INK, LesserRose, RED, Rhumbs, Serpent, Waves, WindRose } from './art.js'
import { HarbourIcon, HarbourMark } from './harbours.js'
import { hash, HEIGHT, labelSize, layout, type Layout, type PlacedRoute, WIDTH } from './layout.js'
import { Age, Frame, PaperDefs, Parchment } from './paper.js'
import { INNER, openWater, type Rect } from './sea.js'
import { Ship } from './ships.js'
import type { MapStrings } from './strings.js'

const SERIF = 'Caudex, Georgia, serif'
const HALO = { stroke: 'rgba(239,223,182,0.9)', strokeWidth: 4, paintOrder: 'stroke', strokeLinejoin: 'round' } as const

const roseAt = (width: number) => ({ x: width - INNER - 104, y: INNER + 104, size: 62 })
const LEGEND_WIDTH = 480
const LEGEND_SCALE = 0.62
const SHIP_ROW = 48
const HARBOUR_ROW = 46
const HARBOUR_HEAD = 40

interface LegendRows {
  ships: [ShipKind, string[]][]
  harbours: [HarbourKind, string[]][]
}

function grouped<K>(protocols: string[], kindOf: (protocol: string) => K): [K, string[]][] {
  const kinds = new Map<K, string[]>()
  for (const protocol of protocols) kinds.set(kindOf(protocol), [...(kinds.get(kindOf(protocol)) ?? []), protocol])
  return [...kinds.entries()]
}

const legendRows = (protocols: string[]): LegendRows => ({ ships: grouped(protocols, shipFor), harbours: grouped(protocols, harbourFor) })

const legendHeight = ({ ships, harbours }: LegendRows) => 62 + ships.length * SHIP_ROW + (harbours.length ? HARBOUR_HEAD + harbours.length * HARBOUR_ROW : 0)

function legendAt(rows: LegendRows, width: number): Rect | null {
  if (rows.ships.length === 0) return null
  const w = LEGEND_WIDTH * LEGEND_SCALE
  const h = legendHeight(rows) * LEGEND_SCALE
  return { x: width - INNER - 14 - w, y: HEIGHT - INNER - 14 - h, w, h }
}
const SERPENT = 1.25
/** The chart stretches to the shape of its window, within reason: from square to very wide. */
const NARROWEST = HEIGHT
const WIDEST = HEIGHT * 3

/** The chart's width in its own units, so that it fills a box of the given size from edge to edge. */
function fit(width: number, height: number): number {
  if (width <= 0 || height <= 0) return WIDTH
  return Math.round(Math.min(WIDEST, Math.max(NARROWEST, (HEIGHT * width) / height)) * 10) / 10
}

/**
 * Measures the box before anything is drawn into it, so the chart is laid out once, for the right
 * shape, and again only when the box changes.
 */
function useChartWidth(box: RefObject<HTMLDivElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null)
  useLayoutEffect(() => {
    const node = box.current
    if (!node) return
    const measure = () => setWidth(fit(node.clientWidth, node.clientHeight))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [box])
  return width
}

interface Decor {
  serpent: Rect | null
  roses: Rect[]
  waves: { x: number; y: number; big: boolean }[]
}

/** Where the drawings go that carry no meaning: into the emptiest sea, clear of the chart's content. */
function decorFor(placed: Layout, reserved: Rect[]): Decor {
  const [serpent, ...roses] = openWater(placed, reserved, [{ w: 180 * SERPENT, h: 50 * SERPENT }, { w: 64, h: 64 }, { w: 64, h: 64 }])
  const keepOut = [...reserved, ...[serpent, ...roses].filter((rect): rect is Rect => rect !== null)]
  const waves: Decor['waves'] = []
  for (let y = 100; y < HEIGHT - 90; y += 58) {
    for (let x = 100 + ((y / 58) % 2) * 44; x < placed.width - 90; x += 88) {
      const jitter = hash(`${x}:${y}`)
      const at = { x: x + (jitter % 34) - 17, y: y + ((jitter >>> 8) % 22) - 11 }
      if (placed.islands.some((island) => Math.hypot(island.x - at.x, island.y - at.y) < island.r * 1.3 + 40)) continue
      if (placed.islets.some((islet) => Math.hypot(islet.x - at.x, islet.y - at.y) < 24)) continue
      if (keepOut.some((r) => at.x > r.x - 20 && at.x < r.x + r.w + 20 && at.y > r.y - 12 && at.y < r.y + r.h + 12)) continue
      waves.push({ ...at, big: ((jitter >>> 16) & 3) === 0 })
    }
  }
  return { serpent, roses: roses.filter((rect): rect is Rect => rect !== null), waves }
}

/** Everything that never moves: paper, rhumb lines, roses, the islands and the age laid over them. */
function StaticChart({ placed, decor, winds }: { placed: Layout; decor: Decor; winds: MapStrings['winds'] }) {
  const { width } = placed
  const rose = roseAt(width)
  const centres = [{ x: rose.x, y: rose.y }, ...decor.roses.map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }))]
  return (
    <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full" aria-hidden="true">
      <PaperDefs width={width} />
      <Parchment width={width} />
      <clipPath id="chart-inner">
        <rect x={INNER} y={INNER} width={width - 2 * INNER} height={HEIGHT - 2 * INNER} />
      </clipPath>
      <g>
        <g clipPath="url(#chart-inner)">
          <Rhumbs centres={centres} />
        </g>
        <Frame width={width} />
        <Waves marks={decor.waves} />
        {decor.roses.map((r) => (
          <LesserRose key={`${r.x}:${r.y}`} x={r.x + r.w / 2} y={r.y + r.h / 2} size={26} />
        ))}
        {decor.serpent ? (
          <Serpent
            x={decor.serpent.x + decor.serpent.w / 2}
            y={decor.serpent.y + decor.serpent.h * 0.78}
            scale={SERPENT}
            flip={decor.serpent.x > width / 2}
          />
        ) : null}

        <g fill="none" stroke={INK} strokeLinejoin="round">
          {placed.islets.map((islet) => (
            <path key={`${islet.x}:${islet.y}:shoal`} d={islet.shoal} strokeWidth="0.6" opacity="0.4" />
          ))}
          {placed.islands.flatMap((island) =>
            island.shoals.map((shoal, index) => (
              <path key={`${island.id}:shoal:${index}`} d={shoal} strokeWidth={0.9 - index * 0.12} opacity={0.5 - index * 0.11} />
            )),
          )}
        </g>
        {placed.islands.map((island) => (
          <g key={island.id} data-island={island.id}>
            <g filter="url(#chart-shore-shade)">
              <path d={island.coast} fill="url(#chart-parchment)" />
              <path d={island.coast} fill="rgba(150,100,40,0.2)" />
            </g>
            <path d={island.coast} fill="none" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
            {island.features.map((feature) => (
              <FeatureMark key={`${feature.x}:${feature.y}`} feature={feature} />
            ))}
          </g>
        ))}
        {placed.islets.map((islet) => (
          <path key={`${islet.x}:${islet.y}`} d={islet.coast} fill="rgba(150,100,40,0.28)" stroke={INK} strokeWidth="1.2" />
        ))}

        <WindRose x={rose.x} y={rose.y} size={rose.size} winds={winds} />
      </g>
      <Age width={width} />
    </svg>
  )
}

/**
 * A label follows a route that runs roughly level, as names do on old charts. On a steep route that
 * would stand the words on end, so there it sits level beside the line instead.
 */
function RouteLabel({ route, lane }: { route: PlacedRoute; lane: string }) {
  const text = { fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, fill: INK, ...HALO }
  const at = route.labelAt
  if (at.beside) {
    return (
      <text x={at.beside.x} y={at.beside.y + 5} textAnchor={at.beside.anchor} {...text}>
        {route.label}
      </text>
    )
  }
  return (
    <>
      <path id={lane} d={route.labelPath} fill="none" />
      <text dy="-9" {...text}>
        <textPath href={`#${lane}`} startOffset={`${Math.round((route.upsideDown ? 1 - at.t : at.t) * 100)}%`} textAnchor="middle">
          {route.label}
        </textPath>
      </text>
    </>
  )
}

function Route({ route, index, reducedMotion, title }: { route: PlacedRoute; index: number; reducedMotion: boolean; title: string }) {
  const flip = route.upsideDown ? 'scale(1 -1)' : undefined
  const duration = `${Math.max(14, Math.round(route.length / 16))}s`
  const lane = `chart-lane-${index}`
  return (
    <g data-route={`${route.from}>${route.to}`} data-via={route.via} mask={route.beyond ? 'url(#chart-edge)' : undefined}>
      <title>{title}</title>
      <path d={route.path} fill="none" stroke="rgba(239,223,182,0.55)" strokeWidth="5" strokeLinecap="round" />
      <path d={route.path} fill="none" stroke={RED} strokeWidth="2" strokeDasharray="9 6" strokeLinecap="round" opacity="0.85" />
      {route.label ? <RouteLabel route={route} lane={lane} /> : null}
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

/** The title on a banner with folded, forked ends, its text following the banner's curve. */
function Banner({ title, x, y }: { title: string; x: number; y: number }) {
  const text = useRef<SVGTextElement>(null)
  const [width, setWidth] = useState(title.length * 15)
  useLayoutEffect(() => {
    const measure = () => {
      const length = text.current?.getComputedTextLength?.()
      if (length) setWidth(length)
    }
    measure()
    document.fonts?.ready.then(measure)
  }, [title])
  const w = width + 96
  const h = 48
  return (
    <g transform={`translate(${x} ${y})`} data-banner="">
      <path d={`M16 16H-42L-28 40-42 64H16Z`} fill="#d9c08a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
      <path d={`M${w - 16} 16H${w + 42}L${w + 28} 40 ${w + 42} 64H${w - 16}Z`} fill="#d9c08a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
      <path d={`M0 ${h}L16 64V${h + 4}Z M${w} ${h}L${w - 16} 64V${h + 4}Z`} fill="#8a6a3a" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
      <path d={`M0 0Q${w / 2} 12 ${w} 0V${h}Q${w / 2} ${h + 12} 0 ${h}Z`} fill="#f1e3bd" stroke={INK} strokeWidth="1.3" />
      <path d={`M6 5Q${w / 2} 16.5 ${w - 6} 5M6 ${h - 5}Q${w / 2} ${h + 6.5} ${w - 6} ${h - 5}`} fill="none" stroke={INK} strokeWidth="0.5" />
      <path id="chart-banner-line" d={`M10 33Q${w / 2} 45 ${w - 10} 33`} fill="none" />
      <text ref={text} fontFamily={SERIF} fontWeight="bold" fontSize="27" letterSpacing="1.2" fill={INK}>
        <textPath href="#chart-banner-line" startOffset="50%" textAnchor="middle">
          {title}
        </textPath>
      </text>
    </g>
  )
}

/** The legend as a cartouche: double rule, corner notches, its heading set between two flourishes. */
function Legend({ rows, strings, at }: { rows: LegendRows; strings: MapStrings; at: Rect }) {
  const height = legendHeight(rows)
  const w = LEGEND_WIDTH
  const notch = 12
  const outline = `M${notch} 0H${w - notch}A${notch} ${notch} 0 0 0 ${w} ${notch}V${height - notch}A${notch} ${notch} 0 0 0 ${w - notch} ${height}H${notch}A${notch} ${notch} 0 0 0 0 ${height - notch}V${notch}A${notch} ${notch} 0 0 0 ${notch} 0Z`
  const harbourTop = 62 + rows.ships.length * SHIP_ROW
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${LEGEND_SCALE})`} aria-label={strings.legend} data-legend-box>
      <path d={outline} fill="rgba(241,227,189,0.93)" stroke={INK} strokeWidth="1.6" transform="translate(3 4)" opacity="0.25" />
      <path d={outline} fill="rgba(241,227,189,0.93)" stroke={INK} strokeWidth="1.6" />
      <path d={outline} fill="none" stroke={INK} strokeWidth="0.6" transform={`translate(7 7) scale(${(w - 14) / w} ${(height - 14) / height})`} />
      <text x={w / 2} y="36" textAnchor="middle" fontFamily={SERIF} fontSize="20" fontWeight="bold" letterSpacing="1.5" fill={INK}>
        {strings.legend}
      </text>
      <path
        d={`M${w / 2 - 105} 29c-30 0-40-8-70-2M${w / 2 + 105} 29c30 0 40-8 70-2M${w / 2 - 100} 33q-20 4-36 2M${w / 2 + 100} 33q20 4 36 2`}
        fill="none"
        stroke={INK}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <circle cx={w / 2 - 177} cy="27" r="2" fill={RED} />
      <circle cx={w / 2 + 177} cy="27" r="2" fill={RED} />
      {rows.ships.map(([kind, names], index) => (
        <g key={kind} transform={`translate(0 ${76 + index * SHIP_ROW})`} data-legend={kind}>
          <g transform="translate(56 0)">
            <Ship kind={kind} />
          </g>
          <text x="104" y="-4" fontFamily={SERIF} fontSize="16" fontWeight="bold" fill={INK}>
            {names.join(', ')}
          </text>
          <text x="104" y="16" fontFamily={SERIF} fontStyle="italic" fontSize="14" fill={INK}>
            {strings.ships[kind]}
          </text>
        </g>
      ))}
      {rows.harbours.length ? (
        <g transform={`translate(0 ${harbourTop})`}>
          <path d={`M40 14H${w / 2 - 50}M${w / 2 + 50} 14H${w - 40}`} stroke={INK} strokeWidth="0.6" />
          <text x={w / 2} y="19" textAnchor="middle" fontFamily={SERIF} fontSize="16" fontWeight="bold" letterSpacing="1.2" fill={INK}>
            {strings.harbourHeading}
          </text>
          {rows.harbours.map(([kind, names], index) => (
            <g key={kind} transform={`translate(0 ${HARBOUR_HEAD + 6 + index * HARBOUR_ROW})`} data-legend-harbour={kind}>
              <g transform="translate(56 6)">
                <HarbourIcon kind={kind} />
              </g>
              <text x="104" y="0" fontFamily={SERIF} fontSize="16" fontWeight="bold" fill={INK}>
                {strings.harbours[kind]}
              </text>
              <text x="104" y="16" fontFamily={SERIF} fontStyle="italic" fontSize="14" fill={INK}>
                {names.join(', ')}
              </text>
            </g>
          ))}
        </g>
      ) : null}
    </g>
  )
}

interface Props {
  map: MapPayload
  strings: MapStrings
  reducedMotion: boolean
}

interface Chart {
  placed: Layout
  decor: Decor
  legend: Rect | null
  rows: LegendRows
}

const charts = new WeakMap<MapPayload, Map<number, Chart>>()

/** Lays out the chart for a width, once: opening it again at the same size costs nothing. */
function chartFor(map: MapPayload, width: number): Chart {
  const known = charts.get(map) ?? new Map<number, Chart>()
  charts.set(map, known)
  const cached = known.get(width)
  if (cached) return cached
  const rows = legendRows([...new Set([...map.islands.flatMap((island) => island.ports), ...map.routes.map((route) => route.via)])])
  const rose = roseAt(width)
  const legend = legendAt(rows, width)
  const reserved: Rect[] = [
    { x: rose.x - 110, y: rose.y - 120, w: 220, h: 230 },
    { x: INNER, y: INNER, w: map.title.length * 16 + 200, h: 90 },
    ...(legend ? [{ x: legend.x - 10, y: legend.y - 10, w: legend.w + 20, h: legend.h + 20 }] : []),
  ]
  const placed = layout(map, width, reserved)
  const chart = { placed, decor: decorFor(placed, reserved), legend, rows }
  known.set(width, chart)
  return chart
}

export function MapView(props: Props) {
  const box = useRef<HTMLDivElement>(null)
  const width = useChartWidth(box)
  return (
    <div ref={box} role="img" aria-label={props.map.title} className="relative size-full">
      {width === null ? null : <ChartView {...props} width={width} />}
    </div>
  )
}

function ChartView({ map, strings, reducedMotion, width }: Props & { width: number }) {
  const { placed, decor, legend, rows } = useMemo(() => chartFor(map, width), [map, width])
  const labelOf = (id: string) => [...placed.islands, ...placed.beyond].find((island) => island.id === id)?.label ?? id

  return (
    <>
      <StaticChart placed={placed} decor={decor} winds={strings.winds} />
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full" style={{ willChange: 'transform' }}>
        <defs>
          <linearGradient id="chart-fade-east" gradientUnits="userSpaceOnUse" x1={width - INNER - 200} x2={width - INNER - 10} y1="0" y2="0">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
          <mask id="chart-edge" maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={HEIGHT}>
            <rect width={width} height={HEIGHT} fill="url(#chart-fade-east)" />
          </mask>
        </defs>
        {placed.routes.map((route, index) => (
          <Route
            key={route.key}
            route={route}
            index={index}
            reducedMotion={reducedMotion}
            title={strings.route(labelOf(route.from), labelOf(route.to), route.via)}
          />
        ))}

        {placed.harbours.map((harbour) => (
          <g key={`${harbour.island}:${harbour.protocol}`} data-harbour={`${harbour.island}:${harbour.protocol}`}>
            <title>{strings.harbour(harbour.protocol, labelOf(harbour.island))}</title>
            <HarbourMark kind={harbourFor(harbour.protocol)} x={harbour.x} y={harbour.y} angle={harbour.angle} />
          </g>
        ))}

        {placed.beyond.map((far) => (
          <text
            key={far.id}
            x={width - INNER - 16}
            y={far.y - 16}
            textAnchor="end"
            fontFamily={SERIF}
            fontStyle="italic"
            fontWeight="bold"
            fontSize="17"
            letterSpacing="0.6"
            fill={INK}
            {...HALO}
            data-beyond={far.id}
          >
            {strings.beyond(far.label)}
          </text>
        ))}

        {placed.islands.map((island) => (
          <text
            key={`${island.id}-label`}
            x={island.x}
            y={island.y + 6}
            textAnchor="middle"
            fontFamily={SERIF}
            fontWeight="bold"
            fontSize={labelSize(island.r)}
            letterSpacing="0.6"
            fill={INK}
            {...HALO}
            strokeWidth={4.5}
          >
            {island.label}
          </text>
        ))}

        <Banner title={map.title} x={INNER + 54} y={INNER + 14} />
        {legend ? <Legend rows={rows} strings={strings} at={legend} /> : null}

        {map.islands.length === 0 ? (
          <text x={width / 2} y={HEIGHT / 2} textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize="24" fill={INK}>
            {strings.empty}
          </text>
        ) : null}
        {map.problems.map((problem, index) => (
          <text key={problem} x={width - INNER - 20} y={HEIGHT - INNER - 20 - index * 20} textAnchor="end" fontFamily={SERIF} fontSize="13" fill={RED}>
            {problem}
          </text>
        ))}
      </svg>
    </>
  )
}
