import { progressOf } from '../../shared/level.js'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import { Tip } from './avatar/Tip.js'
import { Purse } from './Purse.js'

const SEGMENTS = 20

export const percent = (part: number, whole: number) => Math.max(0, Math.min(100, (part / whole) * 100))

export function ExperienceBar({ profile }: { profile: Pick<ProfilePayload, 'experience' | 'pending'> }) {
  const { level, into, needed } = progressOf(profile.experience)
  const pending = profile.pending
  const gained = percent(into, needed)
  const waiting = Math.min(100 - gained, percent(pending.experience, needed))

  return (
    <Tip
      side="above"
      wide
      content={
        <>
          <span className="num text-[13px] text-ink">
            {formatNumber(into)} / {formatNumber(needed)} ({Math.floor(gained)} %)
          </span>
          <span className="text-[11px] text-ink-2">
            Stufe {level} · noch {formatNumber(needed - into)} XP bis Stufe {level + 1}
          </span>
          {pending.quests > 0 ? (
            <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#9fb4ff]">
              Ausstehend: {formatNumber(pending.experience)} XP · <Purse coins={pending.coins} small /> aus{' '}
              {formatNumber(pending.quests)} {pending.quests === 1 ? 'Quest' : 'Quests'}
            </span>
          ) : null}
        </>
      }
    >
      {(describedBy) => (
        <div
          role="meter"
          tabIndex={0}
          aria-label={`Erfahrung, Stufe ${level}`}
          aria-valuemin={0}
          aria-valuemax={needed}
          aria-valuenow={into}
          aria-valuetext={`${formatNumber(into)} von ${formatNumber(needed)} XP`}
          aria-describedby={describedBy}
          className="relative h-4 w-full overflow-hidden rounded-[3px] border border-black/80 bg-black/70 shadow-[inset_0_2px_4px_rgba(0,0,0,0.9)]"
        >
          <div
            data-part="gained"
            className="absolute inset-y-0 left-0 bg-[linear-gradient(180deg,#8a7bf0_0%,#5b4cc8_55%,#3d2f99_100%)]"
            style={{ width: `${gained}%` }}
          />
          {waiting > 0 ? (
            <div
              data-part="pending"
              className="absolute inset-y-0 bg-[#5b6fd6]/45"
              style={{ left: `${gained}%`, width: `${waiting}%` }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, transparent 0 calc(${100 / SEGMENTS}% - 1px), rgba(0,0,0,0.75) calc(${100 / SEGMENTS}% - 1px) ${100 / SEGMENTS}%)`,
            }}
          />
          <span className="num absolute inset-0 grid place-items-center text-[10px] leading-none text-[#f5ecd6] [text-shadow:0_1px_1px_#000,0_0_2px_#000]">
            XP {formatNumber(into)} / {formatNumber(needed)}
          </span>
        </div>
      )}
    </Tip>
  )
}
