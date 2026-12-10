import type { JSX } from 'react'
import type { ShipKind } from '../../shared/map.js'

const INK = '#3a2608'
const HULL = '#6b4421'
const SAIL = '#f4e7c5'
const RED = '#8e2a14'
const STEEL = '#7b8086'
const BRIGHT = '#c3c6c8'
const LAMP = '#e9b949'

const line = { stroke: INK, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const hull = { fill: HULL, stroke: INK, strokeWidth: 1, strokeLinejoin: 'round' } as const
const canvas = { fill: SAIL, stroke: INK, strokeWidth: 0.8, strokeLinejoin: 'round' } as const

/** A square sail bellied out towards the bow, with a shading line where the cloth curves away. */
function SquareSail({ x, top, w, h }: { x: number; top: number; w: number; h: number }) {
  const b = top + h
  return (
    <g>
      <path d={`M${x - w} ${top}Q${x} ${top - 1.5} ${x + w} ${top}Q${x + w + 2.4} ${top + h / 2} ${x + w - 0.6} ${b}Q${x} ${b + 2.2} ${x - w + 0.6} ${b}Q${x - w + 1.6} ${top + h / 2} ${x - w} ${top}Z`} {...canvas} />
      <path d={`M${x + w * 0.45} ${top + 1}q1.2 ${h / 2} 0 ${h - 1}`} {...line} strokeWidth={0.45} opacity={0.6} />
      <path d={`M${x - w - 1.5} ${top}h${2 * w + 3}`} {...line} strokeWidth={1} />
    </g>
  )
}

/** Two curls of white water behind the stern. */
function Wake({ from, reach }: { from: number; reach: number }) {
  return (
    <path
      d={`M${from} 9q${-reach * 0.4} 1.5 ${-reach} 0M${from + 2} 12q${-reach * 0.5} 2 ${-reach * 1.25} 0`}
      {...line}
      strokeWidth={0.7}
      opacity={0.55}
    />
  )
}

function Sloop() {
  return (
    <g>
      <Wake from={-17} reach={10} />
      <path d="M-17 2C-11 3.5 6 3.5 16 0.5 14 7 9 10.5 2 10.5H-12C-15 9-17 6-17 2Z" {...hull} />
      <path d="M-14 6c7 0.8 18 0.8 27-1.8" {...line} strokeWidth={0.5} opacity={0.7} />
      <path d="M15 1l8-3.5" {...line} strokeWidth={1} />
      <path d="M-1 3V-24" {...line} strokeWidth={1.3} />
      <path d="M-2-22C-8-15-12-7-14 0H-2Z" {...canvas} />
      <path d="M-5-13c-1.5 4-2.5 8-3 12" {...line} strokeWidth={0.45} opacity={0.6} />
      <path d="M0-21C4-14 10-6 21-2L0-1Z" {...canvas} />
      <path d="M-1-24l7 1.6-7 1.6" fill={RED} stroke={INK} strokeWidth={0.5} />
    </g>
  )
}

function Galleon() {
  return (
    <g>
      <Wake from={-26} reach={14} />
      <path d="M-28-8H-19L-17 0H18C22-1 25-3 28-6L25 3C21 10 13 12 1 12H-18C-25 10-28 4-28-8Z" {...hull} />
      <path d="M-28-8h9v4h-9z" fill="#8a5a2b" stroke={INK} strokeWidth={0.7} />
      <path d="M-25 3.5c12 1.6 32 1.6 49-1.5" {...line} strokeWidth={0.5} opacity={0.7} />
      {[-13, -6, 1, 8, 15].map((gun) => (
        <rect key={gun} x={gun} y={6} width={2.6} height={2.2} fill={INK} />
      ))}
      <path d="M27-5l11-7" {...line} strokeWidth={1.1} />
      <path d="M-12 0V-27M1 0V-36M14 0V-31" {...line} strokeWidth={1.3} />
      <SquareSail x={-12} top={-24} w={6} h={9} />
      <SquareSail x={-12} top={-13} w={7} h={10} />
      <SquareSail x={1} top={-33} w={7} h={10} />
      <SquareSail x={1} top={-20} w={8.5} h={14} />
      <SquareSail x={14} top={-28} w={6.5} h={9} />
      <SquareSail x={14} top={-17} w={7.5} h={12} />
      <path d="M15-30C22-22 30-15 36-11L16-9Z" {...canvas} />
      <path d="M1-36h9l-3 2.2 3 2.2H1Z" fill={RED} stroke={INK} strokeWidth={0.6} />
    </g>
  )
}

function Steamer() {
  return (
    <g>
      <Wake from={-24} reach={13} />
      <path d="M-24 2H22C24 2 26 0 27-1L24 6C20 10 14 11 6 11H-20C-23 9-24 6-24 2Z" {...hull} />
      <path d="M-22 6c13 1 30 1 46-1.5" {...line} strokeWidth={0.5} opacity={0.7} />
      <path d="M-16-5h24v7h-24z" fill="#d9c6a0" stroke={INK} strokeWidth={0.9} />
      {[-13, -9, -5].map((window) => (
        <rect key={window} x={window} y={-3} width={2} height={2} fill={INK} />
      ))}
      <path d="M-5-5-4-21H2L3-5Z" fill="#2f2a24" stroke={INK} strokeWidth={0.9} />
      <path d="M-4.2-17.5h6.4" stroke={RED} strokeWidth={2} />
      <path
        d="M-3-23c-3-2-1-6 2-5 0-4 6-4 6 0M-6-27c-4-1-4-6 0-6 0-4 6-4 6 0M-14-31c-4 0-5-5-1-6 1-4 7-3 6 1"
        {...line}
        strokeWidth={0.7}
        opacity={0.55}
      />
      <path d="M-1 2A10 10 0 0 1 19 2Z" fill="#8a5a2b" stroke={INK} strokeWidth={0.9} />
      <path d="M9 2V-7M9 2l-7-5M9 2l7-5M9 2l-9-2M9 2l9-2" {...line} strokeWidth={0.6} />
      <path d="M18 2V-14" {...line} strokeWidth={1} />
      <path d="M18-14l6 1.5-6 1.5" fill={RED} stroke={INK} strokeWidth={0.5} />
    </g>
  )
}

function Cog() {
  return (
    <g>
      <Wake from={-16} reach={10} />
      <path d="M-17-1C-12 1 12 1 17-1 16 7 10 11 0 11-10 11-16 7-17-1Z" {...hull} />
      <path d="M-18-8h8v7h-8zM10-6h7v5h-7z" fill="#8a5a2b" stroke={INK} strokeWidth={0.8} />
      <path d="M-14 4.5c9 1.5 20 1.5 29-0.5" {...line} strokeWidth={0.5} opacity={0.7} />
      <path d="M0-1V-30" {...line} strokeWidth={1.4} />
      <SquareSail x={0} top={-26} w={10} h={19} />
      <path d="M-9.2-20H10.6M-8.8-13H10.8" stroke={RED} strokeWidth={2.4} />
      <path d="M0-30l8 2-8 2" fill={RED} stroke={INK} strokeWidth={0.5} />
    </g>
  )
}

const TEETH = Array.from({ length: 8 }, (_, i) => i * 45)

function Automaton() {
  return (
    <g>
      <Wake from={-21} reach={12} />
      <path d="M-21 1H20C23 1 25-1 27-2L23 6C19 10 13 11 5 11H-17C-20 9-21 6-21 1Z" fill={STEEL} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
      <path d="M-19 3.2H22" stroke={BRIGHT} strokeWidth={0.9} />
      <path d="M-9 1.5V10.8M1 1.5V11M11 1.5V10.5" {...line} strokeWidth={0.5} opacity={0.7} />
      {[-17, -13, -5, -1, 5, 9, 15, 19].map((rivet) => (
        <circle key={rivet} cx={rivet} cy={6} r={0.55} fill={INK} />
      ))}
      <path d="M-13 1V-6Q-13-10-9-10H4Q8-10 8-6V1Z" fill={BRIGHT} stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
      <circle cx={-6.5} cy={-5.5} r={2.1} fill={LAMP} stroke={INK} strokeWidth={0.7} />
      <circle cx={0.5} cy={-5.5} r={2.1} fill={LAMP} stroke={INK} strokeWidth={0.7} />
      <path d="M-8-1.5H2.5M-6-1.5v-1.2M-3-1.5v-1.2M0-1.5v-1.2" {...line} strokeWidth={0.6} />
      <path d="M4-10V-29" {...line} strokeWidth={1.2} />
      <g transform="translate(4 -20)">
        {TEETH.map((angle) => (
          <rect key={angle} x={-1.1} y={-6.2} width={2.2} height={2.4} fill={STEEL} stroke={INK} strokeWidth={0.5} transform={`rotate(${angle})`} />
        ))}
        <circle r={4.6} fill={STEEL} stroke={INK} strokeWidth={0.8} />
        <circle r={1.6} fill={BRIGHT} stroke={INK} strokeWidth={0.6} />
      </g>
      <circle cx={4} cy={-30.5} r={1.4} fill={RED} stroke={INK} strokeWidth={0.5} />
      <path d="M7.5-33q2.5 2.5 0 5M10-35q4.5 4.5 0 9" {...line} strokeWidth={0.6} opacity={0.75} />
    </g>
  )
}

const BY_KIND: Record<ShipKind, () => JSX.Element> = {
  sloop: Sloop,
  galleon: Galleon,
  steamer: Steamer,
  automaton: Automaton,
  cog: Cog,
}

export function Ship({ kind }: { kind: ShipKind }) {
  const Drawing = BY_KIND[kind]
  return (
    <g data-ship={kind}>
      <Drawing />
    </g>
  )
}
