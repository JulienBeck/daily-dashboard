import type { JSX } from 'react'
import type { ShipKind } from '../../shared/map.js'

const INK = '#3a2608'
const HULL = '#6b4421'
const SAIL = '#f4e7c5'

function Sloop() {
  return (
    <g>
      <path d="M-16 4h30l-5 7h-21z" fill={HULL} stroke={INK} strokeWidth="1" />
      <path d="M0 4V-20" stroke={INK} strokeWidth="1.4" />
      <path d="M1-19 13 2H1z" fill={SAIL} stroke={INK} strokeWidth="0.9" />
      <path d="M-1-15-12 2h11z" fill={SAIL} stroke={INK} strokeWidth="0.9" />
    </g>
  )
}

function Galleon() {
  return (
    <g>
      <path d="M-26 0h46l-6 12h-32l-8-6z" fill={HULL} stroke={INK} strokeWidth="1" />
      <path d="M-26 0v-7h9v7" fill={HULL} stroke={INK} strokeWidth="1" />
      <path d="M-14 7h4m3 0h4m3 0h4m3 0h4" stroke={INK} strokeWidth="1.2" />
      {[-12, 0, 11].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 0V${-26 + i * 2}`} stroke={INK} strokeWidth="1.3" />
          <path d={`M${x - 7} ${-22 + i * 2}h14l-1 8h-12z`} fill={SAIL} stroke={INK} strokeWidth="0.8" />
          <path d={`M${x - 6} ${-12 + i * 2}h12l-1 8h-10z`} fill={SAIL} stroke={INK} strokeWidth="0.8" />
        </g>
      ))}
      <path d="M0-26h8l-3 2 3 2H0z" fill="#a8321e" stroke={INK} strokeWidth="0.6" />
      <path d="M20 2 30-4" stroke={INK} strokeWidth="1.2" />
    </g>
  )
}

function Steamer() {
  return (
    <g>
      <path d="M-24 2h44l-4 9h-36z" fill={HULL} stroke={INK} strokeWidth="1" />
      <path d="M-14 2v-6h22v6" fill="#d9c6a0" stroke={INK} strokeWidth="1" />
      <path d="M-4-4v-14h7v14" fill="#2f2a24" stroke={INK} strokeWidth="1" />
      <path d="M-4-15h7" stroke="#a8321e" strokeWidth="2" />
      <circle cx="-14" cy="-24" r="3.5" fill="rgba(90,80,70,0.35)" />
      <circle cx="-7" cy="-22" r="3" fill="rgba(90,80,70,0.45)" />
      <circle cx="-20" cy="-28" r="4" fill="rgba(90,80,70,0.25)" />
      <circle cx="4" cy="6" r="7" fill="#c9a46a" stroke={INK} strokeWidth="1" />
      <path d="M4-1v14M-3 6h14M-1 1l10 10M9 1-1 11" stroke={INK} strokeWidth="0.7" />
    </g>
  )
}

function Cog() {
  return (
    <g>
      <path d="M-15 2h30c-2 7-6 9-15 9s-13-2-15-9z" fill={HULL} stroke={INK} strokeWidth="1" />
      <path d="M0 2v-22" stroke={INK} strokeWidth="1.4" />
      <path d="M-9-18h18l-2 15H-7z" fill={SAIL} stroke={INK} strokeWidth="0.9" />
      <path d="M-8-11h16" stroke="#a8321e" strokeWidth="3" />
    </g>
  )
}

const BY_KIND: Record<ShipKind, () => JSX.Element> = {
  sloop: Sloop,
  galleon: Galleon,
  steamer: Steamer,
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
