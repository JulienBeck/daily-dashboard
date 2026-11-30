import { useRef, useState } from 'react'
import { worn } from '../../shared/avatar.js'
import { progressOf } from '../../shared/level.js'
import { formatNumber } from '../../shared/questlog/quest.js'
import type { ProfilePayload } from '../../shared/questlog/types.js'
import type { Viewer } from '../../shared/types.js'
import { signOutUrl } from '../api.js'
import { CharacterSheet } from './avatar/CharacterSheet.js'
import { Inventory } from './avatar/Inventory.js'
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
  onClose,
}: {
  profile: ProfilePayload | null
  error: string | null
  viewer?: Viewer | null
  onClose: () => void
}) {
  const equipment = useEquipment()
  const focus = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<StageState>('loading')

  return (
    <Window label="Profil" onClose={onClose} wide className="grid grid-cols-[minmax(0,400px)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-6 gap-y-3">
      <div className="absolute inset-0 overflow-hidden">
        <Stage
          body={equipment.body}
          worn={worn(equipment.items ?? [])}
          title={`Spielfigur von ${profile?.name ?? 'dir'}`}
          focus={focus}
          onState={setStage}
        />
      </div>
      <CharacterSheet equipment={equipment} focus={focus} stage={stage} />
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
        </div>

        <div className={`${CARD} self-end`}>
          <Inventory equipment={equipment} coins={profile?.coins ?? null} />
        </div>
      </div>
      <div className="relative col-span-2">{profile ? <ExperienceBar profile={profile} /> : null}</div>
    </Window>
  )
}
