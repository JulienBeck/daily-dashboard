import { formatNumber } from '../../shared/questlog/quest.js'
import type { Coins } from '../../shared/questlog/types.js'

const COIN: Record<keyof Coins, { label: string; colour: string }> = {
  gold: { label: 'Gold', colour: '#e2b33c' },
  silver: { label: 'Silber', colour: '#c9ced3' },
  copper: { label: 'Kupfer', colour: '#c27a43' },
}

export function Purse({ coins, small = false }: { coins: Coins; small?: boolean }) {
  const filled = (['gold', 'silver', 'copper'] as const).filter((kind) => coins[kind] > 0)
  const shown = filled.length > 0 ? filled : (['copper'] as const)
  return (
    <span className={`inline-flex items-center ${small ? 'gap-2' : 'gap-2.5'}`}>
      {shown.map((kind) => (
        <span key={kind} className="num inline-flex items-center gap-1" title={COIN[kind].label}>
          {formatNumber(coins[kind])}
          <span
            role="img"
            aria-label={COIN[kind].label}
            className={`inline-block ${small ? 'size-2.5' : 'size-3'} rounded-full border border-black/50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6)]`}
            style={{ background: COIN[kind].colour }}
          />
        </span>
      ))}
    </span>
  )
}
