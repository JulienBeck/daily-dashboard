import { type ItemDef, QUALITY } from '../../../shared/avatar.js'
import { baseStats, bonusStats, STATS } from '../../../shared/stats.js'

export function CharacterStats({ level, worn }: { level: number; worn: readonly ItemDef[] }) {
  const base = baseStats(level)
  const bonus = bonusStats(worn)

  return (
    <section aria-label="Attributes" className="grid gap-1">
      <span className="border-b border-white/10 pb-1 text-[11px] tracking-[0.12em] text-muted uppercase">Attributes</span>
      <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[12px]">
        {STATS.map(({ stat, label, effect }) => (
          <div key={stat} data-stat={stat} title={effect} className="flex items-baseline justify-between gap-2">
            <dt className="text-ink-2">{label}</dt>
            <dd className="num m-0 text-ink">
              {base[stat]}
              {bonus[stat] ? (
                <span className="ml-1" style={{ color: QUALITY.uncommon.colour }}>
                  +{bonus[stat]}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
