import { formatNumber } from '../../shared/questlog/quest.js'
import type { Coins } from '../../shared/questlog/types.js'
import { type Lang, useLocale, useText } from '../i18n.js'

const COLOUR: Record<keyof Coins, string> = { gold: '#e2b33c', silver: '#c9ced3', copper: '#c27a43' }

const TEXT: Record<Lang, Record<keyof Coins, string>> = {
  de: { gold: 'Gold', silver: 'Silber', copper: 'Kupfer' },
  en: { gold: 'Gold', silver: 'Silver', copper: 'Copper' },
}

export function Purse({ coins, small = false }: { coins: Coins; small?: boolean }) {
  const label = useText(TEXT)
  const locale = useLocale()
  const filled = (['gold', 'silver', 'copper'] as const).filter((kind) => coins[kind] > 0)
  const shown = filled.length > 0 ? filled : (['copper'] as const)
  return (
    <span className={`inline-flex items-center ${small ? 'gap-2' : 'gap-2.5'}`}>
      {shown.map((kind) => (
        <span key={kind} className="num inline-flex items-center gap-1" title={label[kind]}>
          {formatNumber(coins[kind], locale)}
          <span
            role="img"
            aria-label={label[kind]}
            className={`inline-block ${small ? 'size-2.5' : 'size-3'} rounded-full border border-black/50 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6)]`}
            style={{ background: COLOUR[kind] }}
          />
        </span>
      ))}
    </span>
  )
}
