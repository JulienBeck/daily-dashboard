import { useText } from '../i18n.js'
import { IconSpeaker } from '../icons.js'
import { useSound } from '../sound.js'

const TEXT = {
  de: { label: 'Töne', on: 'Töne an — klicken zum Ausschalten', off: 'Töne aus — klicken zum Einschalten' },
  en: { label: 'Sound', on: 'Sound on — click to mute', off: 'Sound off — click to unmute' },
}

export function SoundSwitch() {
  const t = useText(TEXT)
  const [on, setOn] = useSound()
  return (
    <button
      type="button"
      aria-label={t.label}
      aria-pressed={on}
      title={on ? t.on : t.off}
      onClick={() => setOn(!on)}
      className="rounded px-1 py-0.5 text-[13px] leading-none text-muted hover:bg-white/10 aria-pressed:bg-white/10 aria-pressed:text-ink"
    >
      <IconSpeaker muted={!on} />
    </button>
  )
}
