import parchment from '../assets/questlog/parchment-fill.webp'
import { INK } from './art.js'
import { HEIGHT } from './layout.js'
import { BAND, FRAME, INNER } from './sea.js'

/** Filters and fills the sheet and its islands share. */
export function PaperDefs({ width }: { width: number }) {
  return (
    <defs>
      <pattern id="chart-parchment" patternUnits="userSpaceOnUse" width={width} height={HEIGHT}>
        <image href={parchment} width={width} height={HEIGHT} preserveAspectRatio="xMidYMid slice" />
      </pattern>
      <radialGradient id="chart-vignette" cx="50%" cy="50%" r="72%">
        <stop offset="0.5" stopColor="rgba(120,80,30,0)" />
        <stop offset="1" stopColor="rgba(90,55,15,0.5)" />
      </radialGradient>
      <filter id="chart-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
        <feColorMatrix values="0 0 0 0 0.24  0 0 0 0 0.15  0 0 0 0 0.04  0.9 0 0 0 -0.36" />
      </filter>
      <filter id="chart-stains" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.0045 0.006" numOctaves="4" seed="23" />
        <feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.26  0 0 0 0 0.07  1.9 0 0 0 -0.88" />
      </filter>
      <filter id="chart-ring" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" result="warp" />
        <feDisplacementMap in="SourceGraphic" in2="warp" scale="9" />
        <feGaussianBlur stdDeviation="0.8" />
      </filter>
      <filter id="chart-shore-shade" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="soft" />
        <feComposite in="SourceAlpha" in2="soft" operator="out" result="rim" />
        <feFlood floodColor="#5a3510" floodOpacity="0.55" />
        <feComposite in2="rim" operator="in" result="shade" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="shade" />
        </feMerge>
      </filter>
    </defs>
  )
}

/** The bare parchment, filling the whole sheet. */
export function Parchment({ width }: { width: number }) {
  return <rect width={width} height={HEIGHT} fill="url(#chart-parchment)" />
}

/** A ring a mug once left on the chart. */
function CoffeeRing({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g filter="url(#chart-ring)" aria-hidden="true">
      <circle cx={x} cy={y} r={r} fill="rgba(120,75,25,0.05)" stroke="rgba(110,65,20,0.2)" strokeWidth="3.2" />
      <circle cx={x + 2} cy={y + 1} r={r - 4} fill="none" stroke="rgba(110,65,20,0.08)" strokeWidth="1.6" />
    </g>
  )
}

/** Age laid over the drawing: grain, broad stains, two coffee rings and a darker rim. */
export function Age({ width }: { width: number }) {
  return (
    <g aria-hidden="true">
      <rect width={width} height={HEIGHT} filter="url(#chart-stains)" style={{ mixBlendMode: 'multiply' }} />
      <rect width={width} height={HEIGHT} filter="url(#chart-grain)" style={{ mixBlendMode: 'multiply' }} />
      <CoffeeRing x={width * 0.63} y={HEIGHT * 0.86} r={62} />
      <CoffeeRing x={width * 0.2} y={HEIGHT * 0.12} r={48} />
      <rect width={width} height={HEIGHT} fill="url(#chart-vignette)" />
    </g>
  )
}

/** The neat line round the chart with a scale band of alternating filled segments, and a light graticule. */
export function Frame({ width }: { width: number }) {
  const w = width - 2 * FRAME
  const h = HEIGHT - 2 * FRAME
  const step = 25
  const along = (length: number) => Array.from({ length: Math.floor(length / step) }, (_, i) => i).filter((i) => i % 2 === 0)
  const meridians = Array.from({ length: Math.floor((width - INNER) / 200) }, (_, i) => (i + 1) * 200)
  return (
    <g aria-hidden="true">
      <g stroke="rgba(58,38,8,0.2)" strokeWidth="0.8">
        {meridians.map((x) => (
          <path key={`v${x}`} d={`M${x} ${INNER}V${HEIGHT - INNER}`} />
        ))}
        {[200, 400, 600, 800].map((y) => (
          <path key={`h${y}`} d={`M${INNER} ${y}H${width - INNER}`} />
        ))}
      </g>
      <g fill="rgba(58,38,8,0.78)">
        {along(w).map((i) => (
          <g key={`x${i}`}>
            <rect x={FRAME + i * step} y={FRAME} width={step} height={BAND / 2} />
            <rect x={FRAME + i * step} y={HEIGHT - FRAME - BAND / 2} width={step} height={BAND / 2} />
          </g>
        ))}
        {along(h).map((i) => (
          <g key={`y${i}`}>
            <rect x={FRAME} y={FRAME + i * step} width={BAND / 2} height={step} />
            <rect x={width - FRAME - BAND / 2} y={FRAME + i * step} width={BAND / 2} height={step} />
          </g>
        ))}
      </g>
      <rect x={FRAME} y={FRAME} width={w} height={h} fill="none" stroke={INK} strokeWidth="2.2" />
      <rect x={FRAME + BAND / 2} y={FRAME + BAND / 2} width={w - BAND} height={h - BAND} fill="none" stroke={INK} strokeWidth="0.5" />
      <rect x={INNER} y={INNER} width={w - 2 * BAND} height={h - 2 * BAND} fill="none" stroke={INK} strokeWidth="1.1" />
      <rect x={INNER + 4} y={INNER + 4} width={w - 2 * BAND - 8} height={h - 2 * BAND - 8} fill="none" stroke={INK} strokeWidth="0.5" />
      {[
        [FRAME, FRAME],
        [width - INNER, FRAME],
        [FRAME, HEIGHT - INNER],
        [width - INNER, HEIGHT - INNER],
      ].map(([x, y]) => (
        <rect key={`${x}:${y}`} x={x} y={y} width={BAND} height={BAND} fill={INK} />
      ))}
    </g>
  )
}
