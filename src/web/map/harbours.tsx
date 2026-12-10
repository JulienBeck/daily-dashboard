import type { HarbourKind } from '../../shared/map.js'
import { INK, RED } from './art.js'

const WOOD = '#8a5a2b'
const STONE = '#e6d3a6'
const LAMP = '#e9b949'

const line = { stroke: INK, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const wall = { fill: STONE, stroke: INK, strokeWidth: 0.8, strokeLinejoin: 'round' } as const

function Jetty() {
  return (
    <>
      <path d="M-2-2.6H17V2.6H-2Z" fill={WOOD} stroke={INK} strokeWidth={0.7} />
      <path d="M2-2.6v5.2M6-2.6v5.2M10-2.6v5.2M14-2.6v5.2" {...line} strokeWidth={0.45} />
      {[6, 11, 16].flatMap((x) => [-3.9, 3.9].map((y) => <circle key={`${x}:${y}`} cx={x} cy={y} r={1.1} fill={INK} />))}
    </>
  )
}

function Mole({ reach, half }: { reach: number; half: number }) {
  return (
    <>
      <path d={`M-3 ${-half}H${reach}V${half}H-3Z`} {...wall} />
      <path d={`M${reach / 2} ${-half}v${half * 2}M-3 0H${reach}`} {...line} strokeWidth={0.4} opacity={0.7} />
    </>
  )
}

function Crane({ seaward }: { seaward: number }) {
  return (
    <>
      <path d="M-4 0h8v-3h-8Z" fill={WOOD} stroke={INK} strokeWidth={0.7} />
      <path d={`M0-3V-17M0-16L${seaward * 11}-20M0-10L${seaward * 6}-18`} {...line} strokeWidth={1.1} />
      <path d={`M${seaward * 11}-20V-9`} {...line} strokeWidth={0.5} />
      <path d={`M${seaward * 11}-9q${seaward * 2} 0 ${seaward * 2} 1.6`} {...line} strokeWidth={0.8} />
      <circle cx={0} cy={-6.5} r={2.6} fill="none" stroke={INK} strokeWidth={0.7} />
    </>
  )
}

function Shed() {
  return (
    <>
      <path d="M-6 0V-6L0-10L6-6V0Z" {...wall} />
      <path d="M-1.5 0V-3.5H1.5V0" {...line} strokeWidth={0.6} />
      <path d="M3-7.8V-12H5V-6.6" fill={INK} stroke={INK} strokeWidth={0.5} />
      <path d="M4-13c-1.5-1.5 0-3 1.5-2.5 0-2 3-2 3 0" {...line} strokeWidth={0.6} opacity={0.6} />
    </>
  )
}

function Beacon() {
  return (
    <>
      <path d="M-3.4 0L-2.2-14H2.2L3.4 0Z" {...wall} />
      <path d="M-3-4h6M-2.6-9h5.2" stroke={INK} strokeWidth={1.4} />
      <path d="M-2.6-14h5.2v-3.4h-5.2Z" fill={LAMP} stroke={INK} strokeWidth={0.7} />
      <path d="M-3.2-17.4L0-20.4L3.2-17.4Z" fill={INK} />
      <path d="M0-20.4V-24" {...line} strokeWidth={0.7} />
      <path d="M4.5-18q1.8 1.8 0 3.6M7-19.6q3.5 3.4 0 6.8M-4.5-18q-1.8 1.8 0 3.6M-7-19.6q-3.5 3.4 0 6.8" {...line} strokeWidth={0.6} opacity={0.75} />
    </>
  )
}

function Warehouse() {
  return (
    <>
      <path d="M-6 0V-11L0-16.5L6-11V0Z" {...wall} />
      <path d="M0-16.5V0" {...line} strokeWidth={0.4} opacity={0.5} />
      <path d="M-1.8 0V-4.2H1.8V0" fill={WOOD} stroke={INK} strokeWidth={0.6} />
      <path d="M-1.4-9.5h2.8v2.6h-2.8Z" fill={INK} />
      <path d="M0-14.6h4.2v2.2" {...line} strokeWidth={0.7} />
    </>
  )
}

function Anchor() {
  return (
    <>
      <circle cx={0} cy={-11.5} r={1.6} fill="none" stroke={INK} strokeWidth={0.9} />
      <path d="M0-10V0M-3.6-8.2H3.6M-6-3.4Q-5 1 0 1Q5 1 6-3.4" {...line} strokeWidth={1.2} />
      <path d="M-6-3.4l-1.4 1.8M-6-3.4l1.9 0.4M6-3.4l1.4 1.8M6-3.4l-1.9 0.4" {...line} strokeWidth={1} />
    </>
  )
}

const SCALE = 1.6

export function HarbourMark({ kind, x, y, angle }: { kind: HarbourKind; x: number; y: number; angle: number }) {
  const out = { x: Math.cos(angle), y: Math.sin(angle) }
  const degrees = (angle * 180) / Math.PI
  const seaward = out.x < -0.2 ? -1 : 1
  const ashore = (inland: number) => `translate(${x - out.x * inland * SCALE} ${y - out.y * inland * SCALE + 2 * SCALE}) scale(${SCALE})`
  return (
    <g data-harbour-kind={kind}>
      <g transform={`translate(${x} ${y}) rotate(${degrees}) scale(${SCALE})`}>
        {kind === 'jetty' ? <Jetty /> : null}
        {kind === 'crane' || kind === 'warehouse' ? <Mole reach={7} half={4.5} /> : null}
        {kind === 'quay' ? <Mole reach={5} half={8} /> : null}
        {kind === 'beacon' ? <Mole reach={6} half={2.6} /> : null}
      </g>
      {kind === 'crane' ? (
        <g transform={ashore(1)}>
          <Crane seaward={seaward} />
        </g>
      ) : null}
      {kind === 'quay' ? (
        <g transform={ashore(11)}>
          <Shed />
        </g>
      ) : null}
      {kind === 'beacon' ? (
        <g transform={ashore(2)}>
          <Beacon />
        </g>
      ) : null}
      {kind === 'warehouse' ? (
        <g transform={ashore(8)}>
          <Warehouse />
        </g>
      ) : null}
      {kind === 'anchorage' ? (
        <g transform={`translate(${x + out.x * 12 * SCALE} ${y + out.y * 12 * SCALE + 6 * SCALE}) scale(${SCALE})`}>
          <Anchor />
        </g>
      ) : null}
      <circle cx={x} cy={y} r={2.8} fill={RED} stroke={INK} strokeWidth={0.6} />
    </g>
  )
}

const ICON_DROP: Record<HarbourKind, number> = { jetty: 0, crane: 10, quay: 15, beacon: 14, warehouse: 12.5, anchorage: -13 }

export function HarbourIcon({ kind }: { kind: HarbourKind }) {
  return (
    <g transform="scale(0.8)">
      {kind === 'jetty' ? <HarbourMark kind={kind} x={-13} y={0} angle={0} /> : <HarbourMark kind={kind} x={0} y={ICON_DROP[kind]} angle={Math.PI / 2} />}
    </g>
  )
}
