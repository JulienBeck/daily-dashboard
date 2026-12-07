import type { Feature } from './layout.js'

export const INK = '#3a2608'
export const RED = '#8e2a14'
export const PAPER = '#efdfb6'
const LIGHT = '#f1e3bd'

const hatch = { stroke: INK, strokeWidth: 0.55, strokeLinecap: 'round', fill: 'none' } as const

/** One mountain with hollow flanks, the lee side shaded and hatched. */
function Peak({ s }: { s: number }) {
  const tip = `${-s * 0.04} ${-s}`
  const lee = `C${s * 0.2} ${-s * 0.62} ${s * 0.42} ${-s * 0.25} ${s * 0.8} 0`
  return (
    <>
      <path
        d={`M${-s * 0.78} 0C${-s * 0.45} ${-s * 0.22} ${-s * 0.28} ${-s * 0.62} ${tip}${lee}Z`}
        fill={LIGHT}
        stroke={INK}
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <path d={`M${tip}${lee}H${s * 0.16}C${s * 0.12} ${-s * 0.35} ${s * 0.06} ${-s * 0.7} ${tip}Z`} fill="rgba(58,38,8,0.3)" />
      <path
        d={[0.3, 0.48, 0.66, 0.84].map((t) => `M${s * (0.1 + t * 0.42)} ${-s * (1 - t) + 1.2}l${s * 0.1} ${s * 0.16}`).join('')}
        {...hatch}
      />
      <path d={`M${-s * 0.3} ${-s * 0.5}q${s * 0.12} ${-s * 0.06} ${s * 0.2} ${-s * 0.2}`} {...hatch} />
    </>
  )
}

/** Mountains, hills, trees and palms in the manner of an engraved chart, drawn from their foot upwards. */
export function FeatureMark({ feature }: { feature: Feature }) {
  const { kind, x, y, size: s, flip } = feature
  const mirror = flip ? -1 : 1
  return (
    <g transform={`translate(${x} ${y}) scale(${mirror} 1)`} data-feature={kind}>
      {kind === 'peak' ? (
        <>
          <g transform={`translate(${s * 0.62} ${s * 0.04}) scale(0.62)`}>
            <Peak s={s} />
          </g>
          <Peak s={s} />
        </>
      ) : kind === 'hill' ? (
        <>
          <path d={`M${-s * 0.9} 0Q0 ${-s * 1.25} ${s * 0.9} 0`} fill={LIGHT} stroke={INK} strokeWidth={0.85} />
          <path d={`M${s * 0.2} ${-s * 0.4}q${s * 0.25} ${s * 0.1} ${s * 0.4} ${s * 0.35}M${s * 0.05} ${-s * 0.2}q${s * 0.2} ${s * 0.08} ${s * 0.3} ${s * 0.2}`} {...hatch} />
        </>
      ) : kind === 'tree' ? (
        <>
          <path d={`M0 0V${-s * 0.6}`} stroke={INK} strokeWidth={0.9} />
          <path
            d={`M0 ${-s * 0.55}c${-s * 0.75} 0 ${-s * 0.85} ${-s * 0.75} ${-s * 0.35} ${-s * 0.95}c${s * 0.05} ${-s * 0.55} ${s * 0.75} ${-s * 0.55} ${s * 0.75} ${-s * 0.05}c${s * 0.45} ${s * 0.2} ${s * 0.3} ${s * 0.95} ${-s * 0.4} ${s * 1}z`}
            fill="rgba(110,120,60,0.45)"
            stroke={INK}
            strokeWidth={0.8}
          />
          <path d={`M${s * 0.15} ${-s * 0.9}q${s * 0.2} ${s * 0.15} ${s * 0.15} ${s * 0.4}`} {...hatch} />
        </>
      ) : (
        <>
          <path d={`M0 0Q${s * 0.12} ${-s * 0.5} ${-s * 0.1} ${-s}`} stroke={INK} strokeWidth={1} fill="none" />
          <path
            d={[
              [-0.75, -0.7],
              [-0.55, -1.25],
              [0.15, -1.3],
              [0.65, -0.85],
              [0.55, -0.55],
            ]
              .map(([dx, dy]) => `M${-s * 0.1} ${-s}q${(dx! * s) / 2} ${-s * 0.25} ${dx! * s} ${(dy! + 1) * s}`)
              .join('')}
            stroke={INK}
            strokeWidth={0.9}
            fill="none"
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  )
}

/** A lily for the north point, as on the wind roses of old charts. */
function FleurDeLis() {
  return (
    <g fill={RED} stroke={INK} strokeWidth="0.6" strokeLinejoin="round">
      <path d="M0-16C4-11 4-5 0 0-4-5-4-11 0-16Z" />
      <path d="M0 0C2-6 7-10 10-6c2 3 0 5-2 4.5C9-3.5 8-5 6.5-4.5 4-4 2-2 0 0Z" />
      <path d="M0 0C-2-6-7-10-10-6c-2 3 0 5 2 4.5C-9-3.5-8-5-6.5-4.5-4-4-2-2 0 0Z" />
      <path d="M-5.5 0h11v2.4h-11z" />
      <path d="M-1.8 2.4 0 7l1.8-4.6Z" />
    </g>
  )
}

/** The great wind rose: 32 points in four ranks, each half shaded like an engraving, north in red. */
export function WindRose({ x, y, size, winds }: { x: number; y: number; size: number; winds: [string, string, string, string] }) {
  const ranks = [
    { every: 1, length: 0.36, width: 0.055, shade: 'rgba(58,38,8,0.55)' },
    { every: 2, length: 0.52, width: 0.075, shade: 'rgba(58,38,8,0.75)' },
    { every: 4, length: 0.74, width: 0.1, shade: INK },
    { every: 8, length: 0.98, width: 0.12, shade: INK },
  ]
  const points = ranks.flatMap((rank, tier) =>
    Array.from({ length: 32 / rank.every }, (_, i) => i * rank.every)
      .filter((i) => ranks.slice(tier + 1).every((higher) => i % higher.every !== 0))
      .map((i) => ({ i, tier, ...rank })),
  )
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" data-rose="wind">
      <circle r={size * 1.12} fill="rgba(241,227,189,0.55)" stroke={INK} strokeWidth="0.6" />
      <circle r={size * 1.04} fill="none" stroke={INK} strokeWidth="1.3" />
      {Array.from({ length: 128 }, (_, i) => (
        <path
          key={i}
          d={`M0 ${-size * 1.04}v${-size * (i % 4 === 0 ? 0.08 : 0.04)}`}
          stroke={INK}
          strokeWidth={i % 4 === 0 ? 0.8 : 0.45}
          transform={`rotate(${i * 2.8125})`}
        />
      ))}
      <circle r={size * 0.62} fill="none" stroke={INK} strokeWidth="0.5" strokeDasharray="1.5 2.5" />
      {points.map(({ i, length, width, shade, tier }) => {
        const L = size * length
        const w = size * width
        const north = i === 0
        return (
          <g key={i} transform={`rotate(${i * 11.25})`}>
            <path d={`M0 0L0 ${-L}L${-w} ${-w * 1.4}Z`} fill={north ? RED : tier % 2 ? shade : LIGHT} stroke={INK} strokeWidth="0.6" strokeLinejoin="round" />
            <path d={`M0 0L0 ${-L}L${w} ${-w * 1.4}Z`} fill={north ? '#c4573a' : tier % 2 ? LIGHT : shade} stroke={INK} strokeWidth="0.6" strokeLinejoin="round" />
          </g>
        )
      })}
      <circle r={size * 0.09} fill={LIGHT} stroke={INK} strokeWidth="0.9" />
      <circle r={size * 0.035} fill={INK} />
      <g transform={`translate(0 ${-size * 1.24})`}>
        <FleurDeLis />
      </g>
      {winds.slice(1).map((letter, index) => {
        const angle = ((index + 1) * Math.PI) / 2
        const reach = size * 1.3
        return (
          <text
            key={letter}
            x={Math.sin(angle) * reach}
            y={-Math.cos(angle) * reach + 6}
            textAnchor="middle"
            fontFamily="Caudex, Georgia, serif"
            fontWeight="bold"
            fontSize={size * 0.22}
            fill={INK}
          >
            {letter}
          </text>
        )
      })}
    </g>
  )
}

/** A small rose where the rhumb lines of one wind centre meet. */
export function LesserRose({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" data-rose="lesser" opacity="0.7">
      <circle r={size} fill="rgba(241,227,189,0.35)" stroke={INK} strokeWidth="0.7" />
      <circle r={size * 0.84} fill="none" stroke={INK} strokeWidth="0.4" />
      {Array.from({ length: 16 }, (_, i) => {
        const long = i % 2 === 0
        const L = size * (long ? 0.8 : 0.5)
        const w = size * (long ? 0.09 : 0.06)
        return (
          <path
            key={i}
            d={`M0 0L${-w} ${-w * 1.4}L0 ${-L}L${w} ${-w * 1.4}Z`}
            fill={i === 0 ? RED : long ? 'rgba(58,38,8,0.55)' : 'none'}
            stroke={INK}
            strokeWidth="0.45"
            transform={`rotate(${i * 22.5})`}
          />
        )
      })}
    </g>
  )
}

/** The lines a pilot laid his course by: 32 from each wind centre, the eight winds darker, the quarter winds in red. */
export function Rhumbs({ centres }: { centres: { x: number; y: number }[] }) {
  return (
    <g fill="none" aria-hidden="true">
      {centres.map(({ x, y }) =>
        Array.from({ length: 32 }, (_, i) => {
          const angle = (i / 32) * Math.PI * 2
          const style =
            i % 4 === 0
              ? { stroke: 'rgba(58,38,8,0.24)', strokeWidth: 0.75 }
              : i % 2 === 0
                ? { stroke: 'rgba(58,38,8,0.15)', strokeWidth: 0.6 }
                : { stroke: 'rgba(142,42,20,0.17)', strokeWidth: 0.55 }
          return <path key={`${x}:${y}:${i}`} d={`M${x} ${y}l${Math.cos(angle) * 4000} ${Math.sin(angle) * 4000}`} {...style} />
        }),
      )}
    </g>
  )
}

/** Little groups of engraved waves, two or three crests each. */
export function Waves({ marks }: { marks: { x: number; y: number; big: boolean }[] }) {
  return (
    <g stroke="rgba(58,38,8,0.4)" strokeWidth="0.9" fill="none" strokeLinecap="round" aria-hidden="true">
      {marks.map(({ x, y, big }) => (
        <path
          key={`${x}:${y}`}
          d={
            big
              ? `M${x - 13} ${y}q4.5-4.5 9 0t9 0t9 0M${x - 6} ${y + 6}q3.5-3.5 7 0t7 0`
              : `M${x - 8} ${y}q4-4 8 0t8 0M${x - 3} ${y + 5}q3-3 6 0`
          }
        />
      ))}
    </g>
  )
}

/** A sea serpent showing two coils, its tail and a crested head above the waves. */
export function Serpent({ x, y, scale = 1, flip = false }: { x: number; y: number; scale?: number; flip?: boolean }) {
  const body = { fill: '#d9c290', stroke: INK, strokeWidth: 1.1, strokeLinejoin: 'round' } as const
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`} aria-hidden="true" data-decor="serpent">
      <path d="M-78 0C-79-11-70-18-63-15c4 2 3 8-1 8-3 0-3-4-1-4-3-1-6 3-6 11Z" {...body} />
      <path d="M-50 0C-48-21-27-21-25 0h-6c-1-11-12-11-13 0Z" {...body} />
      <path d="M-8 0C-6-28 22-28 24 0h-7C16-17 2-17 1 0Z" {...body} />
      <path d="M38 0C39-20 48-33 61-35c8-1 15 2 21 7l-1 4c-4-2-8-2-11-1 4 1 8 3 10 6-6 1-11 0-15-2-5 3-8 10-9 21Z" {...body} />
      <path d="M44-16l-6-5 7 0M48-25l-4-7 7 3M55-31l-1-8 5 6M63-35l3-7 2 7" fill="#d9c290" stroke={INK} strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="69" cy="-29" r="1.5" fill={INK} />
      <path d="M71-26q4 1 8-1" {...hatch} />
      <path d="M-4-12l3-5M3-17l2-5M10-18l1-5M16-15l0-5M-45-10l2-4M-39-14l1-4M-33-12l0-4M45-8l3-4M48-15l3-3" {...hatch} />
      <path d="M-84 2q3-2.5 6 0t6 0M-55 2q3-2.5 6 0M-30 2q3-2.5 6 0M-13 2q3-2.5 6 0M22 2q3-2.5 6 0t6 0M35 2q3-2.5 6 0M56 2q3-2.5 6 0t6 0" {...hatch} strokeWidth={0.8} />
    </g>
  )
}
