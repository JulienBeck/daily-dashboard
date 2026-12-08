import { useRef, useState } from 'react'
import { type Slot, worn } from '../../shared/avatar.js'
import { progressOf } from '../../shared/level.js'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import type { SeasonKey, Viewer } from '../../shared/types.js'
import { signOutUrl } from '../api.js'
import { seasonOf, useBackdrop } from './avatar/backdrop.js'
import { CharacterSheet } from './avatar/CharacterSheet.js'
import { CharacterStats } from './avatar/CharacterStats.js'
import { Inventory } from './avatar/Inventory.js'
import { SeasonSwitch } from './avatar/SeasonSwitch.js'
import { Stage, type StageState } from './avatar/Stage.js'
import { useEquipment } from './avatar/useEquipment.js'
import { ExperienceBar } from './ExperienceBar.js'
import { Window } from './Window.js'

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
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={profile ? `Profil von ${profile.name}` : 'Profil'}
      title={error ? `Profil: ${error}` : (profile?.name ?? 'Profil')}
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
  const equipment = useEquipment()
  const focus = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<StageState>('loading')
  const [spotlight, setSpotlight] = useState<Slot | null>(null)
  const [backdrop, setBackdrop] = useBackdrop()
  const wearing = worn(equipment.items ?? [])

  return (
    // the right column is as wide as eight tiles of the bag; the figure gets the rest
    <Window label="Profil" onClose={onClose} wide className="grid grid-cols-[minmax(0,1fr)_minmax(0,32rem)] grid-rows-[minmax(0,1fr)_auto] gap-x-6 gap-y-3">
      <div className="absolute inset-0 overflow-hidden">
        <Stage
          body={equipment.body}
          worn={wearing}
          title={`Spielfigur von ${profile?.name ?? 'dir'}`}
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
            {stage === 'loading' ? 'Figur wird geladen …' : '3D-Ansicht nicht verfügbar'}
          </p>
        )}
        <div className="absolute top-0 left-0">
          <SeasonSwitch value={backdrop} current={season} onChange={setBackdrop} />
        </div>
      </div>
      <div className="relative grid min-h-0 grid-rows-[auto_1fr] gap-4">
        <div className={`${CARD} grid grid-cols-[auto_1fr] items-center gap-4`}>
          <div className="metal-button size-[64px] cursor-default overflow-hidden hover:filter-none active:transform-none">
            <Avatar profile={profile} size="size-[54px]" />
          </div>
          <div className="min-w-0">
            <h2 className="m-0 truncate text-[24px] font-semibold">{profile?.name ?? 'Profil'}</h2>
            {error ? (
              <p className="m-0 mt-1 text-[12px] text-serious">Profil: {error}</p>
            ) : profile ? (
              <p className="m-0 mt-1 text-[12px] text-ink-2">
                Stufe {progressOf(profile.experience).level} · {formatNumber(profile.completed)}{' '}
                {profile.completed === 1 ? 'Quest' : 'Quests'} erledigt
              </p>
            ) : (
              <p className="m-0 mt-1 text-[12px] text-muted">Profil wird geladen …</p>
            )}
            {viewer ? (
              <p className="m-0 mt-1 text-[11px] text-muted">
                Angemeldet als <span className="text-ink-2">{viewer.name}</span>
                {viewer.member ? null : ' (nicht im Team)'} ·{' '}
                <a href={signOutUrl} className="text-ink-2 underline">
                  Abmelden
                </a>
              </p>
            ) : null}
          </div>
          {profile ? (
            <div className="col-span-2">
              <CharacterStats level={progressOf(profile.experience).level} worn={Object.values(wearing)} />
            </div>
          ) : null}
        </div>

        <div className={`${CARD} grid gap-4 self-end`}>
          <CharacterSheet equipment={equipment} onSelect={setSpotlight} />
          <Inventory equipment={equipment} coins={profile?.coins ?? null} />
        </div>
      </div>
      <div className="relative col-span-2">{profile ? <ExperienceBar profile={profile} /> : null}</div>
    </Window>
  )
}
