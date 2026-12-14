import { useRef, useState } from 'react'
import { type Slot, worn } from '../../shared/avatar.js'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import type { SeasonKey, Viewer } from '../../shared/types.js'
import { signOutUrl } from '../api.js'
import { useLocale, useText } from '../i18n.js'
import { seasonOf, useBackdrop } from './avatar/backdrop.js'
import { CharacterSheet } from './avatar/CharacterSheet.js'
import { CharacterStats } from './avatar/CharacterStats.js'
import { Inventory } from './avatar/Inventory.js'
import { SeasonSwitch } from './avatar/SeasonSwitch.js'
import { Stage, STAGE_TEXT, type StageState } from './avatar/Stage.js'
import { useEquipment } from './avatar/useEquipment.js'
import { Purse } from './Purse.js'
import { Window } from './Window.js'

const TEXT = {
  de: {
    profile: 'Profil',
    profileOf: (name: string) => `Profil von ${name}`,
    failed: (error: string) => `Profil: ${error}`,
    loading: 'Profil wird geladen …',
    figureOf: (name: string | undefined) => `Spielfigur von ${name ?? 'dir'}`,
    summary: (done: string, count: number) => `${done} ${count === 1 ? 'Quest' : 'Quests'} erledigt`,
    pending: 'Ausstehend:',
    from: (count: string, quests: number) => `aus ${count} ${quests === 1 ? 'Quest' : 'Quests'}`,
    signedInAs: 'Angemeldet als',
    notInTeam: ' (nicht im Team)',
    signOut: 'Abmelden',
  },
  en: {
    profile: 'Profile',
    profileOf: (name: string) => `Profile of ${name}`,
    failed: (error: string) => `Profile: ${error}`,
    loading: 'Loading profile …',
    figureOf: (name: string | undefined) => (name ? `${name}'s character` : 'Your character'),
    summary: (done: string, count: number) => `${done} ${count === 1 ? 'quest' : 'quests'} completed`,
    pending: 'Pending:',
    from: (count: string, quests: number) => `from ${count} ${quests === 1 ? 'quest' : 'quests'}`,
    signedInAs: 'Signed in as',
    notInTeam: ' (not in the team)',
    signOut: 'Sign out',
  },
}

const CARD = 'rounded-md border border-white/10 bg-black/60 px-4 py-3 backdrop-blur-[2px]'

export const initialsOf = (name: string) =>
  name
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase())
    .slice(0, 2)
    .join('')

function Avatar({ profile, size }: { profile: ProfilePayload | null; size: string }) {
  return profile?.avatar ? (
    <img src={profile.avatar} alt="" className={`${size} object-cover`} />
  ) : (
    <span className={`${size} grid place-items-center text-[13px] font-semibold`}>
      {profile ? initialsOf(profile.name) : '?'}
    </span>
  )
}

export function ProfileButton({
  profile,
  error,
  onOpen,
}: {
  profile: ProfilePayload | null
  error: string | null
  onOpen: () => void
}) {
  const t = useText(TEXT)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={profile ? t.profileOf(profile.name) : t.profile}
      title={error ? t.failed(error) : (profile?.name ?? t.profile)}
      className="metal-button size-12 shrink-0 overflow-hidden"
    >
      <Avatar profile={profile} size="size-[38px]" />
    </button>
  )
}

export function ProfileWindow({
  profile,
  error,
  viewer = null,
  season = 'winter',
  onClose,
}: {
  profile: ProfilePayload | null
  error: string | null
  viewer?: Viewer | null
  season?: SeasonKey
  onClose: () => void
}) {
  const t = useText(TEXT)
  const stageText = useText(STAGE_TEXT)
  const locale = useLocale()
  const equipment = useEquipment()
  const focus = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<StageState>('loading')
  const [spotlight, setSpotlight] = useState<Slot | null>(null)
  const [backdrop, setBackdrop] = useBackdrop()
  const wearing = worn(equipment.items ?? [])

  return (
    // the right column is as wide as eight tiles of the bag; the figure gets the rest
    <Window label={t.profile} onClose={onClose} wide className="grid grid-cols-[minmax(0,1fr)_minmax(0,32rem)] grid-rows-[minmax(0,1fr)] gap-x-6">
      <div className="absolute inset-0 overflow-hidden">
        <Stage
          body={equipment.body}
          worn={wearing}
          title={t.figureOf(profile?.name)}
          focus={focus}
          season={seasonOf(backdrop, season)}
          spotlight={spotlight}
          onState={setStage}
        />
      </div>
      {/* the figure stands here alone; its slots sit with the bag, so none of them covers it */}
      <div ref={focus} data-stage-focus className="pointer-events-none relative h-[max(386px,calc(90vh-5.375rem))] min-w-0">
        {stage === 'ready' ? null : (
          <p className="absolute inset-0 m-0 grid place-items-center text-center text-[12px] text-muted">
            {stage === 'loading' ? stageText.loading : stageText.failed}
          </p>
        )}
        <div className="absolute top-0 left-0">
          <SeasonSwitch value={backdrop} current={season} onChange={setBackdrop} />
        </div>
      </div>
      <div className="relative grid min-h-0 grid-rows-[auto_1fr] gap-4">
        <div className={`${CARD} grid grid-cols-[auto_1fr] items-center gap-4`}>
          <div className="metal-button size-[64px] cursor-gauntlet overflow-hidden hover:filter-none active:transform-none">
            <Avatar profile={profile} size="size-[54px]" />
          </div>
          <div className="min-w-0">
            <h2 className="m-0 truncate text-[24px] font-semibold">{profile?.name ?? t.profile}</h2>
            {error ? (
              <p className="m-0 mt-1 text-[12px] text-serious">{t.failed(error)}</p>
            ) : profile ? (
              <>
                <p className="m-0 mt-1 text-[12px] text-ink-2">
                  {t.summary(formatNumber(profile.completed, locale), profile.completed)}
                </p>
                {profile.pending.quests > 0 ? (
                  <p className="m-0 mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#9fb4ff]">
                    {t.pending} <Purse coins={profile.pending.coins} small />{' '}
                    {t.from(formatNumber(profile.pending.quests, locale), profile.pending.quests)}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="m-0 mt-1 text-[12px] text-muted">{t.loading}</p>
            )}
            {viewer ? (
              <p className="m-0 mt-1 text-[11px] text-muted">
                {t.signedInAs} <span className="text-ink-2">{viewer.name}</span>
                {viewer.member ? null : t.notInTeam} ·{' '}
                <a href={signOutUrl} className="text-ink-2 underline">
                  {t.signOut}
                </a>
              </p>
            ) : null}
          </div>
          {profile ? (
            <div className="col-span-2">
              <CharacterStats worn={Object.values(wearing)} />
            </div>
          ) : null}
        </div>

        <div className={`${CARD} grid gap-4 self-end`}>
          <CharacterSheet equipment={equipment} onSelect={setSpotlight} />
          <Inventory equipment={equipment} coins={profile?.coins ?? null} />
        </div>
      </div>
    </Window>
  )
}
